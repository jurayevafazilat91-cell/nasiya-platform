import { defineConfig } from "drizzle-kit";

// `npm run db:generate` only reads the schema; migrations are applied by `npm run db:migrate`.
export default defineConfig({
  schema: "./db/schema/index.ts",
  out: "./db/migrations",
  dialect: "postgresql",
});
