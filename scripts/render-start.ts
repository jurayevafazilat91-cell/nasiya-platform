// Render start command (render.yaml, DECISIONS D-020): prepares the database, then runs `next start`.
// MIGRATION_DATABASE_URL is Render's default database user, which owns the schema. The app itself
// connects as nasiya_app (no BYPASSRLS, owns nothing), created or updated here with APP_DB_PASSWORD.
import { spawn } from "node:child_process";
import { Client } from "pg";
import { runMigrations } from "../db/migrate";

function need(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

async function main() {
  const ownerUrl = need("MIGRATION_DATABASE_URL");
  const appPassword = need("APP_DB_PASSWORD");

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
  console.log("Database ready.");

  const appUrl = new URL(ownerUrl);
  appUrl.username = "nasiya_app";
  appUrl.password = appPassword;
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: appUrl.toString(),
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? need("RENDER_EXTERNAL_URL"),
  };
  // The web server never needs the owner's credentials.
  delete env.MIGRATION_DATABASE_URL;
  delete env.APP_DB_PASSWORD;

  const next = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start"], { stdio: "inherit", env });
  for (const signal of ["SIGTERM", "SIGINT"] as const) process.on(signal, () => next.kill(signal));
  next.on("exit", (code) => process.exit(code ?? 1));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
