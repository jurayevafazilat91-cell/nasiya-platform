import { and, asc, eq, ne } from "drizzle-orm";
import { branches } from "@/db/schema";
import { canAccessBranch } from "@/server/authz/permissions";
import { pgError } from "@/server/db";
import { audit, ensure, inTenant, requireId, ServiceError } from "@/server/services/context";
import { ensureWithinLimit } from "@/server/services/settings";
import type { Membership } from "@/server/services/tenancy";

// Branches are store settings (owner, D-019); staff managers read them to assign branch scopes,
// limited to the branches they cover themselves.
export async function listBranches(actor: Membership) {
  ensure(actor, "store.settings", "staff.manage");
  return inTenant(actor, async (tx) => {
    const rows = await tx.select().from(branches).orderBy(asc(branches.createdAt), asc(branches.name));
    return rows.filter((b) => canAccessBranch(actor, b.id));
  });
}

async function uniqueName<T>(write: () => Promise<T>) {
  try {
    return await write();
  } catch (e) {
    if (pgError(e)?.constraint === "branches_tenant_id_name_key") throw new ServiceError("branchNameTaken");
    throw e;
  }
}

export async function createBranch(actor: Membership, name: string) {
  ensure(actor, "store.settings");
  return inTenant(actor, async (tx) => {
    await ensureWithinLimit(tx, "branches");
    const [branch] = await uniqueName(() =>
      tx.insert(branches).values({ tenantId: actor.tenant.id, name }).returning({ id: branches.id }),
    );
    await audit(tx, actor, { action: "branch.create", objectType: "branch", objectId: branch.id, branchId: branch.id, diff: { name } });
    return branch;
  });
}

export async function renameBranch(actor: Membership, id: string, name: string) {
  ensure(actor, "store.settings");
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [before] = await tx.select({ name: branches.name }).from(branches).where(eq(branches.id, id));
    if (!before) throw new ServiceError("notFound");
    if (before.name === name) return;
    await uniqueName(() => tx.update(branches).set({ name }).where(eq(branches.id, id)));
    await audit(tx, actor, { action: "branch.rename", objectType: "branch", objectId: id, branchId: id, diff: { from: before.name, to: name } });
  });
}

export async function setBranchActive(actor: Membership, id: string, isActive: boolean) {
  ensure(actor, "store.settings");
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [branch] = await tx.select().from(branches).where(eq(branches.id, id)).for("update");
    if (!branch) throw new ServiceError("notFound");
    if (branch.isActive === isActive) return;
    if (!isActive) {
      const others = await tx
        .select({ id: branches.id })
        .from(branches)
        .where(and(eq(branches.isActive, true), ne(branches.id, id)))
        .limit(1);
      if (others.length === 0) throw new ServiceError("lastBranch");
    } else {
      await ensureWithinLimit(tx, "branches");
    }
    await tx.update(branches).set({ isActive }).where(eq(branches.id, id));
    await audit(tx, actor, {
      action: isActive ? "branch.activate" : "branch.deactivate",
      objectType: "branch",
      objectId: id,
      branchId: id,
    });
  });
}
