import { z } from "zod";

// Server configuration, validated once at startup. Values come from the environment
// (.env.local in development, created by `npm run db:local -- init`).
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // Must be the restricted app role (nasiya_app), never the owner: RLS depends on it.
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  // "off" only while the site has no SMTP_URL.
  AUTH_EMAIL_VERIFICATION: z.enum(["on", "off"]).default("on"),
  // The mailbox that sends sign-up and password letters, smtps://user:password@host (`npm run email:setup`).
  SMTP_URL: z.url({ protocol: /^smtps$/ }).optional(),
  // Sign-in with Google (`npm run google:setup`); without both the button says it is not connected.
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  // Free models for the assistant (`npm run ai:setup`); a provider without its key is skipped.
  GROQ_API_KEY: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  // Bearer token of the daily job (/api/jobs/daily); without it the endpoint is off.
  CRON_SECRET: z.string().min(32).optional(),
});

export const env = schema.parse(process.env);
