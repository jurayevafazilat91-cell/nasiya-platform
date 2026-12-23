import { bigint, index, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { tenants } from "./tenancy";

export const ACTOR_KINDS = ["user", "customer", "system"] as const;

// Append-only for the app role (INSERT, SELECT). tenant_id is null for platform and sign-in events,
// which the app role can write but not read. chain_seq, prev_hash and hash are filled by the
// audit_logs_chain trigger (db/migrations/0001_rls.sql): each row hashes the previous row of the same
// tenant (or of the platform chain), so editing or deleting history breaks the chain.
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    actorUserId: text("actor_user_id"),
    actorKind: text("actor_kind", { enum: ACTOR_KINDS }).notNull().default("user"),
    branchId: uuid("branch_id"), // null since D-029; part of the hash, so older rows keep it
    action: text("action").notNull(),
    objectType: text("object_type").notNull(),
    objectId: text("object_id"),
    diff: jsonb("diff"),
    requestId: text("request_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    chainSeq: bigint("chain_seq", { mode: "number" }).notNull().default(0),
    prevHash: text("prev_hash"),
    hash: text("hash").notNull().default(""),
  },
  (t) => [
    unique("audit_logs_tenant_id_chain_seq_key").on(t.tenantId, t.chainSeq).nullsNotDistinct(),
    index("audit_logs_tenant_id_created_at_idx").on(t.tenantId, t.createdAt),
    index("audit_logs_object_idx").on(t.tenantId, t.objectType, t.objectId),
  ],
);
