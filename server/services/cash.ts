import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { branches, CASH_KINDS, cashMovements, cashSessions, user } from "@/db/schema";
import type { Tx } from "@/server/db";
import { audit, ensure, ensureBranchAccess, inScope, inTenant, mapPgError, outer, requireId, ServiceError, usableBranch } from "@/server/services/context";
import { notify } from "@/server/services/notifications";
import type { Membership } from "@/server/services/tenancy";

// Cash sessions (PRD G-2, G-8; USER_FLOWS 12). Every cash in or out is a cash_movements row of an
// open session; expected cash at close = opening float + Σ movements.

const expected = sql<string>`(${cashSessions.openingFloat} + coalesce((select sum(m.amount) from cash_movements m where m.session_id = ${outer(cashSessions.id)}), 0))`;

export async function openSession(actor: Membership, input: { branchId: string; openingFloat: bigint }) {
  ensure(actor, "cash_session.open");
  return inTenant(actor, async (tx) => {
    await usableBranch(tx, actor, input.branchId);
    const [s] = await tx.insert(cashSessions).values({ tenantId: actor.tenant.id, branchId: input.branchId, cashierId: actor.userId, openingFloat: input.openingFloat }).returning({ id: cashSessions.id });
    await audit(tx, actor, { action: "cash.open", objectType: "cash_session", objectId: s.id, branchId: input.branchId, diff: { openingFloat: input.openingFloat.toString() } });
    return s;
  }).catch((e) => mapPgError(e, { cash_sessions_one_open_key: "sessionOpen" }));
}

export async function closeSession(actor: Membership, sessionId: string, counted: bigint, note: string | null) {
  ensure(actor, "cash_session.close");
  requireId(sessionId);
  return inTenant(actor, async (tx) => {
    const [s] = await tx.select({ id: cashSessions.id, branchId: cashSessions.branchId, cashierId: cashSessions.cashierId, closedAt: cashSessions.closedAt }).from(cashSessions).where(eq(cashSessions.id, sessionId)).for("update");
    if (!s) throw new ServiceError("notFound");
    ensureBranchAccess(actor, s.branchId);
    // Cashiers close their own session; a manager may close anyone's in their branches.
    if (s.cashierId !== actor.userId && !actor.permissions.has("staff.manage")) throw new ServiceError("forbidden");
    if (s.closedAt) throw new ServiceError("sessionClosed");
    // Counted after the lock: sales holding the till (tillFor) have committed by now.
    const [{ value }] = await tx.select({ value: expected }).from(cashSessions).where(eq(cashSessions.id, sessionId));
    const exp = BigInt(value);
    await tx.update(cashSessions).set({ closedAt: new Date(), expectedAmount: exp, countedAmount: counted, note }).where(eq(cashSessions.id, sessionId));
    const difference = counted - exp;
    await audit(tx, actor, { action: "cash.close", objectType: "cash_session", objectId: sessionId, branchId: s.branchId, diff: { expected: exp.toString(), counted: counted.toString(), difference: difference.toString() } });
    if (difference !== 0n) {
      await notify(tx, actor.tenant.id, { permission: "staff.manage", branchId: s.branchId, kind: "cashDifference", dedupeKey: `cash:${sessionId}`, data: { amount: difference.toString(), sessionId } });
    }
    return { expected: exp, counted, difference };
  });
}

// The till a cash sale or payment goes to: the actor's own open session at the branch, otherwise
// the branch's most recently opened one (DECISIONS D-022).
export async function tillFor(tx: Tx, actor: Membership, branchId: string) {
  const open = await tx
    .select({ id: cashSessions.id, cashierId: cashSessions.cashierId })
    .from(cashSessions)
    .where(and(eq(cashSessions.branchId, branchId), isNull(cashSessions.closedAt)))
    .orderBy(desc(cashSessions.openedAt))
    .for("share"); // closeSession waits for this transaction, so its expected amount includes it
  const till = open.find((s) => s.cashierId === actor.userId) ?? open[0];
  if (!till) throw new ServiceError("noCashSession");
  return till.id;
}

export async function addCash(
  tx: Tx,
  actor: Membership,
  sessionId: string,
  entry: { kind: (typeof CASH_KINDS)[number]; amount: bigint; refType: string; refId: string },
) {
  await tx.insert(cashMovements).values({ tenantId: actor.tenant.id, sessionId, actorId: actor.userId, ...entry });
}

const sessionFields = {
  id: cashSessions.id,
  branchId: cashSessions.branchId,
  branchName: branches.name,
  cashierId: cashSessions.cashierId,
  cashierName: user.name,
  openedAt: cashSessions.openedAt,
  closedAt: cashSessions.closedAt,
  openingFloat: cashSessions.openingFloat,
  expectedNow: expected,
  expectedAmount: cashSessions.expectedAmount,
  countedAmount: cashSessions.countedAmount,
  note: cashSessions.note,
};

export async function listSessions(actor: Membership, filter: { openOnly?: boolean; mine?: boolean } = {}) {
  ensure(actor, "cash_session.open", "cash_session.close", "report.view");
  // Without report access a cashier sees only their own sessions.
  const onlyMine = filter.mine || !actor.permissions.has("report.view");
  return inTenant(actor, (tx) =>
    tx
      .select(sessionFields)
      .from(cashSessions)
      .innerJoin(branches, eq(branches.id, cashSessions.branchId))
      .innerJoin(user, eq(user.id, cashSessions.cashierId))
      .where(and(inScope(actor, cashSessions.branchId), onlyMine ? eq(cashSessions.cashierId, actor.userId) : undefined, filter.openOnly ? isNull(cashSessions.closedAt) : undefined))
      .orderBy(desc(cashSessions.openedAt))
      .limit(100),
  );
}

export async function sessionDetail(actor: Membership, id: string) {
  ensure(actor, "cash_session.open", "cash_session.close", "report.view");
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [s] = await tx.select(sessionFields).from(cashSessions).innerJoin(branches, eq(branches.id, cashSessions.branchId)).innerJoin(user, eq(user.id, cashSessions.cashierId)).where(eq(cashSessions.id, id));
    if (!s) throw new ServiceError("notFound");
    ensureBranchAccess(actor, s.branchId);
    if (s.cashierId !== actor.userId && !actor.permissions.has("report.view")) throw new ServiceError("notFound");
    const movements = await tx.select().from(cashMovements).where(eq(cashMovements.sessionId, id)).orderBy(desc(cashMovements.createdAt));
    return { ...s, movements };
  });
}
