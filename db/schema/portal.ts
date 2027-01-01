// Customer portal access, the store's Telegram bot and the reminders sent to customers (PRD H, I).
import { sql } from "drizzle-orm";
import { bigint, check, date, foreignKey, index, integer, jsonb, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, tenantRef, userRef } from "./catalog";
import type { GoodsDocument } from "@/lib/goods";
import { customers } from "./sales";

// DECISIONS D-005: a 128-bit token in a QR/link; only its SHA-256 is stored. Five wrong phone
// checks lock it for 15 minutes; the seller can revoke it.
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

// The store's own Telegram bot (DECISIONS D-035). `token` is encrypted; null means disconnected: the row stays,
// so the same bot finds the chats of its customers (customers.telegram_chat_id) when it comes back.
export const telegramBots = pgTable(
  "telegram_bots",
  {
    tenantId: tenantRef().primaryKey(),
    botId: bigint("bot_id", { mode: "number" }).notNull(),
    username: text("username").notNull(),
    token: text("token"),
    // Where the seller gets the daily list, and the last day it was sent.
    sellerChatId: bigint("seller_chat_id", { mode: "number" }),
    listSentOn: date("list_sent_on"),
    // Goods read off photos in the seller's chat, each under a message of the bot with a button that adds them (D-056).
    goodsDrafts: jsonb("goods_drafts").$type<{ message: number; goods: GoodsDocument }[]>().notNull().default([]),
  },
  // A bot has one webhook, so it serves one store.
  (t) => [uniqueIndex("telegram_bots_bot_id_key").on(t.botId).where(sql`${t.token} is not null`)],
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
