import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

// Applies db/migrations as the schema owner. `reset` wipes the schema first and is refused
// unless the database name ends in _test.
export async function runMigrations(url: string, { reset = false } = {}) {
  if (reset && !new URL(url).pathname.endsWith("_test")) {
    throw new Error("reset is only allowed on a *_test database");
  }
  const db = drizzle(url);
  try {
    if (reset) {
      await db.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA IF EXISTS archive CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;`);
    }
    await migrate(db, { migrationsFolder: "db/migrations" });
  } finally {
    await db.$client.end();
  }
}
