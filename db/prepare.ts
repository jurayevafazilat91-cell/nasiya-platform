import { Client } from "pg";
import { runMigrations } from "./migrate";

// Makes a hosted database ready for the app: ownerUrl's user owns the schema, the app connects as
// nasiya_app (no BYPASSRLS, owns nothing), created or updated here. Returns the app's address.
export async function prepareDatabase(ownerUrl: string, appPassword: string) {
  const client = new Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    const password = client.escapeLiteral(appPassword);
    const { rowCount } = await client.query("SELECT 1 FROM pg_roles WHERE rolname = 'nasiya_app'");
    // CREATE ROLE defaults to NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS; stated anyway.
    await client.query(
      rowCount
        ? `ALTER ROLE nasiya_app WITH LOGIN PASSWORD ${password}`
        : `CREATE ROLE nasiya_app LOGIN PASSWORD ${password} NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`,
    );
    const { rows } = await client.query<{ db: string }>("SELECT current_database() AS db");
    await client.query(`GRANT CONNECT ON DATABASE ${client.escapeIdentifier(rows[0].db)} TO nasiya_app`);
  } finally {
    await client.end();
  }

  await runMigrations(ownerUrl);

  const appUrl = new URL(ownerUrl);
  appUrl.username = "nasiya_app";
  appUrl.password = appPassword;
  return appUrl.toString();
}
