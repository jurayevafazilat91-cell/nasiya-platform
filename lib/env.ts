import { z } from "zod";

// Server configuration, validated once at startup. Values come from the environment
// (.env.local in development, created by `npm run db:local -- init`).
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // Must be the restricted app role (nasiya_app), never the owner: RLS depends on it.
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
});

export const env = schema.parse(process.env);
