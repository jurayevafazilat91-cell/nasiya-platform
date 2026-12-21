-- Existing refunds get a random key (ALTER fills them; the ledger stays UPDATE-free), then the
-- default goes so every new refund must bring its own key (FI-8).
ALTER TABLE "refunds" ADD COLUMN "idempotency_key" text NOT NULL DEFAULT gen_random_uuid()::text;--> statement-breakpoint
ALTER TABLE "refunds" ALTER COLUMN "idempotency_key" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_tenant_id_idempotency_key_key" UNIQUE("tenant_id","idempotency_key");
