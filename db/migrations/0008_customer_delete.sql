-- Deleting a customer: erased when nothing refers to the profile, otherwise hidden with removed_at.
ALTER TABLE "customers" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
GRANT UPDATE (removed_at), DELETE ON customers TO nasiya_app;--> statement-breakpoint
GRANT DELETE ON portal_tokens TO nasiya_app;
