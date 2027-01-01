CREATE TABLE "auth_pin" (
	"user_id" text PRIMARY KEY NOT NULL,
	"hash" text NOT NULL,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"reset_hash" text,
	"reset_sent_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_pin_reset_hash_unique" UNIQUE("reset_hash")
);
--> statement-breakpoint
CREATE TABLE "auth_unlock" (
	"session_id" text PRIMARY KEY NOT NULL,
	"token_hash" text NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auth_pin" ADD CONSTRAINT "auth_pin_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_unlock" ADD CONSTRAINT "auth_unlock_session_id_auth_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."auth_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Identity of a user, like the other auth_* tables: no tenant data, so no tenant_id and no RLS.
GRANT SELECT, INSERT, UPDATE ON auth_pin TO nasiya_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON auth_unlock TO nasiya_app;
