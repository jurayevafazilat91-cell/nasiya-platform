-- One-time cluster setup: roles and databases. Run as a superuser with psql:
--   psql -v owner_pw=... -v app_pw=... -f db/setup.sql
-- scripts/local-db.mjs runs this for the local dev cluster; CI runs it against its service container.
-- On a managed host (Neon), create the same two roles with SQL (not the console, whose roles may bypass RLS).

-- Owns the schema and runs migrations.
CREATE ROLE nasiya_owner LOGIN PASSWORD :'owner_pw';

-- The application connects as this role. It must never own tables or bypass RLS.
CREATE ROLE nasiya_app LOGIN PASSWORD :'app_pw' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;

CREATE DATABASE nasiya_dev OWNER nasiya_owner;
CREATE DATABASE nasiya_test OWNER nasiya_owner;
