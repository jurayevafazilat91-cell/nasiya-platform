// Customer portal access, notifications, and the platform's plans and settings (PRD H, I, P).
import { sql } from "drizzle-orm";
import { boolean, check, date, foreignKey, index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { createdAt, money, tenantRef, userRef } from "./catalog";
import { customers } from "./sales";
import { memberships, tenants } from "./tenancy";

// DECISIONS D-005: a 128-bit token in a QR/link; only its SHA-256 is stored. Five wrong phone
// checks lock it for 15 minutes; staff can revoke it.
export const portalTokens = pgTable(
  "portal_tokens",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    createdBy: userRef("created_by"),
    createdAt: createdAt(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    failedAttempts: integer("failed_attempts").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (t) => [
    unique("portal_tokens_tenant_id_id_key").on(t.tenantId, t.id),
    foreignKey({ columns: [t.tenantId, t.customerId], foreignColumns: [customers.tenantId, customers.id] }),
  ],
);

// In-app notifications for staff (PRD I-1), one row per recipient.
export const notifications = pgTable(
  "in_app_notifications",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    membershipId: uuid("membership_id").notNull(),
    kind: text("kind").notNull(),
    data: jsonb("data").$type<Record<string, string | number>>().notNull().default({}),
    dedupeKey: text("dedupe_key").notNull(),
    createdAt: createdAt(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (t) => [
    unique("in_app_notifications_dedupe_key").on(t.tenantId, t.membershipId, t.dedupeKey),
    index("in_app_notifications_member_idx").on(t.tenantId, t.membershipId, t.createdAt),
    foreignKey({ columns: [t.tenantId, t.membershipId], foreignColumns: [memberships.tenantId, memberships.id] }).onDelete("cascade"),
  ],
);

export const OUTBOX_STATUSES = ["pending", "sent", "failed", "cancelled"] as const;

// Customer messages go through an outbox (PRD I-3): one row per dedupe key, retried with backoff,
// and never part of a payment or agreement transaction.
export const outbox = pgTable(
  "notification_outbox",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    channel: text("channel").notNull(),
    customerId: uuid("customer_id").notNull(),
    templateKey: text("template_key").notNull(),
    payload: jsonb("payload").$type<Record<string, string>>().notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    status: text("status", { enum: OUTBOX_STATUSES }).notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    lastError: text("last_error"),
    createdAt: createdAt(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [
    unique("notification_outbox_dedupe_key").on(t.tenantId, t.dedupeKey),
    index("notification_outbox_due_idx").on(t.status, t.nextAttemptAt),
    foreignKey({ columns: [t.tenantId, t.customerId], foreignColumns: [customers.tenantId, customers.id] }),
    check("notification_outbox_status_check", sql`${t.status} in ('pending', 'sent', 'failed', 'cancelled')`),
  ],
);

// Platform tables (no tenant): plan catalogue and settings. Limits: null = unlimited.
export type PlanLimits = { branches: number | null; staff: number | null; products: number | null };

export const plans = pgTable("plans", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  limits: jsonb("limits").$type<PlanLimits>().notNull(),
  priceUzs: money("price_uzs"), // null = price not set yet (Q-P1)
  isPublic: boolean("is_public").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

export const SUBSCRIPTION_STATUSES = ["trial", "active", "past_due", "cancelled"] as const;

// Manual subscription status in the MVP (PRD P-2). A tenant without a row is on the "starter" plan.
export const subscriptions = pgTable(
  "tenant_subscriptions",
  {
    tenantId: uuid("tenant_id")
      .primaryKey()
      .references(() => tenants.id),
    planKey: text("plan_key")
      .notNull()
      .references(() => plans.key),
    status: text("status", { enum: SUBSCRIPTION_STATUSES }).notNull().default("active"),
    currentPeriodEnd: date("current_period_end", { mode: "string" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("tenant_subscriptions_status_check", sql`${t.status} in ('trial', 'active', 'past_due', 'cancelled')`)],
);

// e.g. bhm_uzs (PRD P-3), with the date it applies from.
export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  effectiveFrom: date("effective_from", { mode: "string" }),
  updatedBy: userRef("updated_by"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
