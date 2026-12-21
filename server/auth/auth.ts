import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, isAPIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins";
import { account, auditLogs, rateLimit, session, user, verification } from "@/db/schema";
import { env } from "@/lib/env";
import { isStaffUsername } from "@/lib/validation";
import { sendEmail, type Email } from "@/server/adapters/email";
import { db } from "@/server/db";
import { clearMustChangePassword } from "@/server/services/tenancy";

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

// Identity and sessions only (DECISIONS D-004). Tenants, roles and permissions are our own tables.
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
  // /is-username-available would let anyone test which phones are staff of a store.
  disabledPaths: ["/is-username-available"],
  hooks: {
    // Staff usernames are set only by our server (server/services/staff.ts), never through the
    // public endpoints, so nobody can claim a store's staff login in advance.
    before: createAuthMiddleware(async (ctx) => {
      if ((ctx.path === "/sign-up/email" || ctx.path === "/update-user") && ctx.body?.username !== undefined) {
        throw new APIError("BAD_REQUEST", { message: "username is set by the store" });
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-in/email" || ctx.path === "/sign-in/username") {
        const userId = ctx.context.newSession?.user.id ?? null;
        await auditAuthEvent(userId ? "auth.sign_in" : "auth.sign_in_failed", userId);
      }
      // Runs after failures too (returned is then an APIError).
      if (ctx.path === "/change-password" && !isAPIError(ctx.context.returned)) {
        const userId = ctx.context.session?.user.id;
        if (userId) {
          await clearMustChangePassword(userId);
          await auditAuthEvent("auth.password_change", userId);
        }
      }
    }),
  },
  plugins: [
    // Staff sign-in by store + phone (DECISIONS D-018). Usernames are written by our server only.
    username({ maxUsernameLength: 60, usernameValidator: isStaffUsername, displayUsername: false }),
    nextCookies(), // must stay last
  ],
});
