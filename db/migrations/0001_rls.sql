-- Tenant isolation, privileges of the app role, and the audit hash chain.
-- Runs as nasiya_owner (db/setup.sql). The app connects as nasiya_app, which owns nothing,
-- cannot bypass RLS, and only gets the privileges granted here: a new table is invisible to the
-- app until a migration grants it.

-- Request context, set per transaction by server/db.ts with set_config(..., true).
CREATE FUNCTION app_tenant_id() RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('app.tenant_id', true), '')::uuid $$;

CREATE FUNCTION app_user_id() RETURNS text LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('app.user_id', true), '') $$;

GRANT USAGE ON SCHEMA public TO nasiya_app;

-- Better Auth tables: identity only, no tenant data, managed by the library.
GRANT SELECT, INSERT, UPDATE, DELETE
  ON auth_user, auth_session, auth_account, auth_verification, auth_rate_limit
  TO nasiya_app;

GRANT SELECT, INSERT, UPDATE ON tenants TO nasiya_app;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON branches, memberships, roles, role_permissions, membership_roles, membership_branches
  TO nasiya_app;
GRANT SELECT, INSERT ON audit_logs TO nasiya_app;

-- Every tenant table: rows of the current tenant only. FORCE applies RLS to the table owner too.
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tenants
  USING (id = app_tenant_id()) WITH CHECK (id = app_tenant_id());
-- Before a tenant is chosen (no tenant context), a signed-in user may list the tenants they are an
-- active member of. Once a tenant context is set, only that tenant is visible.
CREATE POLICY member_of ON tenants FOR SELECT
  USING (app_tenant_id() IS NULL AND EXISTS (
    SELECT 1 FROM memberships m
    WHERE m.tenant_id = tenants.id AND m.user_id = app_user_id() AND m.status = 'active'
  ));

-- Slugs are public (they are URLs): anyone may read the directory, a tenant may only add its own.
GRANT SELECT, INSERT ON tenant_slugs TO nasiya_app;
ALTER TABLE tenant_slugs ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_slugs FORCE ROW LEVEL SECURITY;
CREATE POLICY public_read ON tenant_slugs FOR SELECT USING (true);
CREATE POLICY tenant_insert ON tenant_slugs FOR INSERT WITH CHECK (tenant_id = app_tenant_id());

ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON memberships
  USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
CREATE POLICY own_memberships ON memberships FOR SELECT
  USING (app_tenant_id() IS NULL AND user_id = app_user_id());

ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON branches
  USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON roles
  USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON role_permissions
  USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

ALTER TABLE membership_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE membership_roles FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON membership_roles
  USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

ALTER TABLE membership_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE membership_branches FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON membership_branches
  USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Audit: the app may add rows for its tenant, or platform rows (tenant_id null, e.g. sign-in
-- events), and read only its tenant's rows. No UPDATE or DELETE grant exists.
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_read ON audit_logs FOR SELECT
  USING (tenant_id = app_tenant_id());
CREATE POLICY tenant_append ON audit_logs FOR INSERT
  WITH CHECK (tenant_id IS NULL OR tenant_id = app_tenant_id());

-- Hash chain. Heads live in a table the app role cannot touch; the trigger runs as the owner.
-- Locking the head row serialises appends per chain, so chain_seq has no gaps or forks.
CREATE TABLE audit_chain_heads (
  chain_key uuid PRIMARY KEY,
  seq bigint NOT NULL,
  hash text NOT NULL
);
REVOKE ALL ON audit_chain_heads FROM PUBLIC;

-- The hashed content of a row; also used to verify the chain (tests/integration/audit.test.ts).
CREATE FUNCTION audit_row_hash(r audit_logs) RETURNS text LANGUAGE sql IMMUTABLE
AS $$
  SELECT encode(sha256(convert_to(concat_ws('|',
    coalesce(r.prev_hash, ''), r.chain_seq, coalesce(r.tenant_id::text, ''),
    coalesce(r.actor_user_id, ''), r.actor_kind, coalesce(r.branch_id::text, ''),
    r.action, r.object_type, coalesce(r.object_id, ''), coalesce(r.diff::text, ''),
    coalesce(r.request_id, ''),
    to_char(r.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  ), 'UTF8')), 'hex')
$$;

CREATE FUNCTION audit_logs_chain() RETURNS trigger LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  k uuid := coalesce(NEW.tenant_id, '00000000-0000-0000-0000-000000000000');
  head_seq bigint;
  head_hash text;
BEGIN
  INSERT INTO audit_chain_heads (chain_key, seq, hash) VALUES (k, 0, '') ON CONFLICT DO NOTHING;
  SELECT seq, hash INTO head_seq, head_hash FROM audit_chain_heads WHERE chain_key = k FOR UPDATE;
  NEW.chain_seq := head_seq + 1;
  NEW.prev_hash := nullif(head_hash, '');
  NEW.hash := audit_row_hash(NEW);
  UPDATE audit_chain_heads SET seq = NEW.chain_seq, hash = NEW.hash WHERE chain_key = k;
  RETURN NEW;
END
$$;

CREATE TRIGGER audit_logs_chain BEFORE INSERT ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_chain();
