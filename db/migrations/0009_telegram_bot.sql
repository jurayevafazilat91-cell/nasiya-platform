CREATE TABLE "telegram_bots" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"bot_id" bigint NOT NULL,
	"username" text NOT NULL,
	"token" text,
	"seller_chat_id" bigint,
	"list_sent_on" date
);
--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "telegram_chat_id" bigint;--> statement-breakpoint
ALTER TABLE "telegram_bots" ADD CONSTRAINT "telegram_bots_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "telegram_bots_bot_id_key" ON "telegram_bots" USING btree ("bot_id") WHERE "telegram_bots"."token" is not null;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON telegram_bots TO nasiya_app;--> statement-breakpoint
GRANT UPDATE (telegram_chat_id) ON customers TO nasiya_app;--> statement-breakpoint
ALTER TABLE telegram_bots ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE telegram_bots FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY tenant_isolation ON telegram_bots USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
