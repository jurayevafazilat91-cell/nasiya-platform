// npm run db:migrate            -> MIGRATION_DATABASE_URL
// npm run db:migrate -- --test  -> TEST_MIGRATION_DATABASE_URL
import { existsSync } from "node:fs";
import { runMigrations } from "../db/migrate";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const name = process.argv.includes("--test") ? "TEST_MIGRATION_DATABASE_URL" : "MIGRATION_DATABASE_URL";
const url = process.env[name];
if (!url) throw new Error(`${name} is not set`);

runMigrations(url).then(() => console.log(`Migrations applied (${name}).`));
