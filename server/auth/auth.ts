import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware, isAPIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { account, auditLogs, rateLimit, session, user, verification } from "@/db/schema";
import { env } from "@/lib/env";
import { sendEmail, type Email } from "@/server/adapters/email";
import { db } from "@/server/db";

// Not awaited, so response timing does not reveal whether an account exists.
function sendInBackground(email: Email) {
  sendEmail(email).catch(() => console.error("Email delivery failed"));
}

// Sign-in and account security events belong to no tenant (tenant_id null).
async function auditAuthEvent(action: string, userId: string | null) {
  await db.insert(auditLogs).values({ tenantId: null, actorUserId: userId, action, objectType: "user", objectId: userId });
}

// shortcut: the Render demo (D-020) has no email provider, so verification is off there;
// turn it back on with a provider before any real data (gate G1).
const verifyEmail = env.NODE_ENV === "production" && env.AUTH_EMAIL_VERIFICATION === "on";

// Identity and sessions only (DECISIONS D-004). Tenants and memberships are our own tables.
export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, session, account, verification, rateLimit },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    requireEmailVerification: verifyEmail,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) =>
      sendInBackground({
        to: user.email,
        subject: "Parolni tiklash / Восстановление пароля",
        text: `Parolni tiklash uchun havola (1 soat amal qiladi):\nСсылка для восстановления пароля (действует 1 час):\n\n${url}`,
      }),
    onPasswordReset: async ({ user }) => auditAuthEvent("auth.password_reset", user.id),
  },
  emailVerification: {
    sendOnSignUp: verifyEmail,
    sendVerificationEmail: async ({ user, url }) =>
      sendInBackground({
        to: user.email,
        subject: "Emailni tasdiqlang / Подтвердите email",
        text: `Emailni tasdiqlash uchun havola:\nСсылка для подтверждения email:\n\n${url}`,
      }),
  },
  // Applies to HTTP requests to /api/auth/* only, not to auth.api calls made on the server; so
  // sign-in, sign-up and password reset go through the client (lib/auth-client.ts).
  rateLimit: { enabled: true, storage: "database" },
  // Cloudflare sets the first one itself, so a visitor cannot forge it. Without an address every visitor shares one limit.
  advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"] } },
  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-in/email") {
        const userId = ctx.context.newSession?.user.id ?? null;
        await auditAuthEvent(userId ? "auth.sign_in" : "auth.sign_in_failed", userId);
      }
      // Runs after failures too (returned is then an APIError).
      if (ctx.path === "/change-password" && !isAPIError(ctx.context.returned)) {
        const userId = ctx.context.session?.user.id;
        if (userId) await auditAuthEvent("auth.password_change", userId);
      }
    }),
  },
  plugins: [nextCookies()], // must stay last
});
