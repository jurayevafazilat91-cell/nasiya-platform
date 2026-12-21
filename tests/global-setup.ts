import { existsSync } from "node:fs";
import { runMigrations } from "../db/migrate";

// Fresh test schema for every run (refused unless the database name ends in _test).
export default async function setup() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const url = process.env.TEST_MIGRATION_DATABASE_URL;
  if (!url) throw new Error("TEST_MIGRATION_DATABASE_URL is not set (run `npm run db:local -- init`)");
  await runMigrations(url, { reset: true });
}
