-- One seller per store: no branches, staff accounts, cash shifts, plans or platform admin
-- (DECISIONS D-029). Nothing is lost: whole tables move to the "archive" schema, which the app role
-- cannot reach, and dropped columns are copied there first. audit_logs.branch_id stays, because it is
-- part of the hash chain; so do terms_snapshot and terms_hash of every contract.

-- RLS is forced on the owner too, so without this the reads and updates below would match no rows.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['tenants', 'memberships', 'portal_tokens', 'sales', 'sale_returns', 'installment_agreements', 'payments', 'refunds'] LOOP
    EXECUTE format('ALTER TABLE %I NO FORCE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;--> statement-breakpoint

-- Which branch and cash shift each document belonged to.
CREATE TABLE archive.record_branches AS
  SELECT tenant_id, 'sale' AS kind, id AS record_id, branch_id, cash_session_id FROM sales
  UNION ALL SELECT tenant_id, 'sale_return', id, NULL, cash_session_id FROM sale_returns
  UNION ALL SELECT tenant_id, 'agreement', id, branch_id, NULL FROM installment_agreements
  UNION ALL SELECT tenant_id, 'payment', id, branch_id, cash_session_id FROM payments
  UNION ALL SELECT tenant_id, 'refund', id, branch_id, cash_session_id FROM refunds;--> statement-breakpoint
CREATE TABLE archive.tenant_statuses AS SELECT id AS tenant_id, status FROM tenants;--> statement-breakpoint
CREATE TABLE archive.membership_states AS SELECT tenant_id, id AS membership_id, user_id, status, must_change_password FROM memberships;--> statement-breakpoint
CREATE TABLE archive.staff_logins AS SELECT id AS user_id, username FROM auth_user WHERE username IS NOT NULL;--> statement-breakpoint
CREATE TABLE archive.staff_accounts AS SELECT a.* FROM auth_account a JOIN archive.staff_logins s ON s.user_id = a.user_id;--> statement-breakpoint

-- The base calculation value (BHM) was one platform setting; now each store keeps its own.
UPDATE tenants SET settings = settings || jsonb_build_object('bhm', (p.value #>> '{}')::bigint)
  FROM platform_settings p WHERE p.key = 'bhm_uzs' AND p.value #>> '{}' ~ '^[1-9][0-9]{0,8}$';--> statement-breakpoint

-- A store the platform had closed stays closed, for its members and its customers.
UPDATE portal_tokens p SET revoked_at = now() FROM tenants t
  WHERE t.id = p.tenant_id AND t.status = 'suspended' AND p.revoked_at IS NULL;--> statement-breakpoint
UPDATE memberships m SET status = 'suspended' FROM tenants t
  WHERE t.id = m.tenant_id AND t.status = 'suspended' AND m.status = 'active';--> statement-breakpoint
-- Elsewhere the account that opened the store stays (it signs in by email and is the oldest one).
UPDATE memberships m SET status = 'removed'
  FROM (
    SELECT m2.id, row_number() OVER (PARTITION BY m2.tenant_id ORDER BY u.username IS NOT NULL, m2.created_at, m2.id) AS place
    FROM memberships m2 JOIN auth_user u ON u.id = m2.user_id WHERE m2.status = 'active'
  ) ranked
  WHERE ranked.id = m.id AND ranked.place > 1;--> statement-breakpoint
-- Former staff can no longer sign in.
DELETE FROM auth_session s USING archive.staff_logins l WHERE l.user_id = s.user_id;--> statement-breakpoint
DELETE FROM auth_account a USING archive.staff_logins l WHERE l.user_id = a.user_id;--> statement-breakpoint

-- Dropping a column drops its foreign keys, checks and indexes with it.
ALTER TABLE sales DROP COLUMN branch_id, DROP COLUMN cash_session_id;--> statement-breakpoint
ALTER TABLE sale_returns DROP COLUMN cash_session_id;--> statement-breakpoint
ALTER TABLE installment_agreements DROP COLUMN branch_id;--> statement-breakpoint
ALTER TABLE payments DROP COLUMN branch_id, DROP COLUMN cash_session_id;--> statement-breakpoint
ALTER TABLE refunds DROP COLUMN branch_id, DROP COLUMN cash_session_id;--> statement-breakpoint
ALTER TABLE tenants DROP COLUMN status;--> statement-breakpoint
ALTER TABLE memberships DROP COLUMN must_change_password;--> statement-breakpoint
ALTER TABLE auth_user DROP COLUMN username;--> statement-breakpoint
ALTER TABLE sale_returns ADD CONSTRAINT sale_returns_amount_check CHECK (amount >= 0);--> statement-breakpoint
ALTER TABLE payments ADD CONSTRAINT payments_method_check CHECK (method in ('cash', 'card', 'transfer', 'credit'));--> statement-breakpoint
ALTER TABLE refunds ADD CONSTRAINT refunds_check CHECK (amount > 0);--> statement-breakpoint
CREATE UNIQUE INDEX memberships_one_active_key ON memberships (tenant_id) WHERE status = 'active';--> statement-breakpoint
CREATE INDEX sales_created_idx ON sales (tenant_id, created_at);--> statement-breakpoint
CREATE INDEX payments_received_idx ON payments (tenant_id, created_at);--> statement-breakpoint

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['tenants', 'memberships', 'portal_tokens', 'sales', 'sale_returns', 'installment_agreements', 'payments', 'refunds'] LOOP
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY[
    'branches', 'membership_branches', 'cash_sessions', 'cash_movements', 'in_app_notifications',
    'plans', 'tenant_subscriptions', 'platform_settings'
  ] LOOP
    EXECUTE format('REVOKE ALL ON %I FROM nasiya_app', t);
    EXECUTE format('ALTER TABLE %I SET SCHEMA archive', t);
  END LOOP;
END $$;
