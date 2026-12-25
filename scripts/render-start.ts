// Render start command (render.yaml, DECISIONS D-020): prepares the database, then runs `next start`.
// MIGRATION_DATABASE_URL is Render's default database user, which owns the schema. The app itself
// connects as nasiya_app with APP_DB_PASSWORD (db/prepare.ts).
import { spawn } from "node:child_process";
import { prepareDatabase } from "../db/prepare";

function need(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

async function main() {
  const ownerUrl = need("MIGRATION_DATABASE_URL");
  const appPassword = need("APP_DB_PASSWORD");

  const appUrl = await prepareDatabase(ownerUrl, appPassword);
  console.log("Database ready.");

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: appUrl,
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
