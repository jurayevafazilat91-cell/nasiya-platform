import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware, isAPIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { account, auditLogs, rateLimit, session, user, verification } from "@/db/schema";
import { env } from "@/lib/env";
import { sendEmail, type Email } from "@/server/adapters/email";
import { buttonLetter } from "@/server/adapters/letter";
import { db } from "@/server/db";

// Not awaited, so response timing does not reveal whether an account exists.
function sendInBackground(email: Email) {
  sendEmail(email).catch((e) => console.error("Email delivery failed:", e instanceof Error ? e.message : "unknown"));
}

// Sign-in and account security events belong to no tenant (tenant_id null).
export async function auditAuthEvent(action: string, userId: string | null) {
  await db.insert(auditLogs).values({ tenantId: null, actorUserId: userId, action, objectType: "user", objectId: userId });
}

// On for the live site (wrangler.jsonc, D-032); off where there is no mailbox.
const verifyEmail = env.NODE_ENV === "production" && env.AUTH_EMAIL_VERIFICATION === "on";

// We only learn who the person is and never call Google again, so its tokens are not kept.
const withoutTokens = async <T extends object>(data: T) => ({ data: { ...data, accessToken: null, refreshToken: null, idToken: null } });

const google =
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, prompt: "select_account" as const }
    : undefined;
export const googleReady = Boolean(google);

// Identity and sessions only (DECISIONS D-004). Tenants and memberships are our own tables.
export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, session, account, verification, rateLimit },
  }),
  // An existing account is joined to Google only if its email was confirmed here (Better Auth's default):
  // otherwise whoever signed up first with somebody else's address would share the account.
  socialProviders: google ? { google } : {},
  databaseHooks: { account: { create: { before: withoutTokens }, update: { before: withoutTokens } } },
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
        ...buttonLetter({
          uz: { title: "Yangi parol qoʻying", lead: "Tugma 1 soat ishlaydi. Buni siz soʻramagan boʻlsangiz, xatga eʼtibor bermang: parolingiz oʻzgarmaydi.", button: "Yangi parol qoʻyish" },
          ru: { title: "Задайте новый пароль", lead: "Кнопка работает 1 час. Если вы этого не просили, ничего не делайте: пароль не изменится.", button: "Задать новый пароль" },
          url,
        }),
      }),
    onPasswordReset: async ({ user }) => auditAuthEvent("auth.password_reset", user.id),
  },
  emailVerification: {
    sendOnSignUp: verifyEmail,
    autoSignInAfterVerification: true, // the link leads to /app, where the store is created
    sendVerificationEmail: async ({ user, url }) =>
      sendInBackground({
        to: user.email,
        subject: "Emailni tasdiqlang / Подтвердите email",
        ...buttonLetter({
          uz: { title: "Emailingizni tasdiqlang", lead: "Tugmani bossangiz, saytga kirasiz. U 1 soat ishlaydi. Roʻyxatdan oʻtmagan boʻlsangiz, xatga eʼtibor bermang.", button: "Emailni tasdiqlash" },
          ru: { title: "Подтвердите email", lead: "Нажмите кнопку, чтобы войти на сайт. Она работает 1 час. Если вы не регистрировались, ничего не делайте.", button: "Подтвердить email" },
          url,
        }),
      }),
  },
  // Applies to HTTP requests to /api/auth/* only, not to auth.api calls made on the server; so
  // sign-in, sign-up and password reset go through the client (lib/auth-client.ts).
  // These three send a letter to any address given, so an hour allows a client only a few: the free mailbox
  // has some 500 letters a day, and nobody's inbox may be flooded through us.
  rateLimit: {
    enabled: true,
    storage: "database",
    customRules: Object.fromEntries(["/sign-up/email", "/request-password-reset", "/send-verification-email"].map((path) => [path, { window: 3600, max: 10 }])),
  },
  // Cloudflare sets the first one itself, so a visitor cannot forge it. Without an address every visitor shares one limit.
  advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"] } },
  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-in/email") {
        const userId = ctx.context.newSession?.user.id ?? null;
        await auditAuthEvent(userId ? "auth.sign_in" : "auth.sign_in_failed", userId);
      }
      if (ctx.path === "/callback/:id" && ctx.context.newSession) await auditAuthEvent("auth.sign_in", ctx.context.newSession.user.id);
      // Runs after failures too (returned is then an APIError).
      if (ctx.path === "/change-password" && !isAPIError(ctx.context.returned)) {
        const userId = ctx.context.session?.user.id;
        if (userId) await auditAuthEvent("auth.password_change", userId);
      }
    }),
  },
  plugins: [nextCookies()], // must stay last
});
