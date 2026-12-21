import { z } from "zod";

// Server configuration, validated once at startup. Values come from the environment
// (.env.local in development, created by `npm run db:local -- init`).
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // Must be the restricted app role (nasiya_app), never the owner: RLS depends on it.
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  // "off" only on the Render demo, which has no email provider (DECISIONS D-020).
  AUTH_EMAIL_VERIFICATION: z.enum(["on", "off"]).default("on"),
  // Bearer token of the daily job (/api/jobs/daily); without it the endpoint is off.
  CRON_SECRET: z.string().min(32).optional(),
  // Comma-separated emails of platform admins (/platform), DECISIONS D-024.
  PLATFORM_ADMIN_EMAILS: z.string().optional(),
});

export const env = schema.parse(process.env);
