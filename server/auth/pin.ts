import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, eq, gt, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import { pin, session, unlock } from "@/db/schema";
import { env } from "@/lib/env";
import { sendEmail } from "@/server/adapters/email";
import { buttonLetter } from "@/server/adapters/letter";
import { auditAuthEvent } from "@/server/auth/auth";
import { db } from "@/server/db";

// The seller's own code in front of the cabinet (DECISIONS D-052, D-053). Being signed in is not enough: the
// session also has to be opened with the code, and stays open only in this browser (a cookie that goes when it
// closes) and only while it is used.

export const PIN_COOKIE = "nasiya_pin";
const MAX_ATTEMPTS = 5;
const idle = sql`now() - interval '15 minutes'`; // the same as IDLE in components/idle-lock.tsx

type Session = { session: { id: string }; user: { id: string; email: string } };
export type PinError = "wrongPin" | "pinLocked" | "pinLockedDay";

const sha = (token: string) => createHash("sha256").update(token).digest("hex");
// Six digits are allowed, and a million codes are tried in hours against any hash, so a stolen database must not be enough: the server's secret goes in too.
const secret = (userId: string, code: string) => createHmac("sha256", env.BETTER_AUTH_SECRET).update(`pin:${userId}:${code}`).digest("base64url");

// "none": the seller has not chosen a code yet.
export async function pinState(s: Session, token: string | undefined): Promise<"none" | "locked" | "open"> {
  const [row] = await db
    .select({
      open: sql<boolean | null>`${unlock.tokenHash} = ${sha(token ?? "")} and ${unlock.seenAt} > ${idle}`,
      stale: sql<boolean | null>`${unlock.seenAt} < now() - interval '1 minute'`,
    })
    .from(pin)
    .leftJoin(unlock, eq(unlock.sessionId, s.session.id))
    .where(eq(pin.userId, s.user.id));
  if (!row) return "none";
  if (!row.open) return "locked";
  if (row.stale) await db.update(unlock).set({ seenAt: sql`now()` }).where(eq(unlock.sessionId, s.session.id)); // at most one write a minute
  return "open";
}

// Opens the cabinet for this session; the token goes into the cookie.
export async function unlockSession(sessionId: string) {
  const token = randomBytes(32).toString("base64url");
  const opened = { tokenHash: sha(token), seenAt: sql`now()` };
  await db.insert(unlock).values({ sessionId, ...opened }).onConflictDoUpdate({ target: unlock.sessionId, set: opened });
  return token;
}

export async function lockSession(sessionId: string) {
  await db.delete(unlock).where(eq(unlock.sessionId, sessionId));
}

// Every other device of the user asks for the code again.
async function lockOthers(userId: string, keep = "") {
  const sessions = db.select({ id: session.id }).from(session).where(and(eq(session.userId, userId), ne(session.id, keep)));
  await db.delete(unlock).where(inArray(unlock.sessionId, sessions));
}

// An attempt is counted before the code is compared, so guesses sent at the same moment are counted too. The fifth
// miss closes the lock for 15 minutes, every fifth after it for a day: a stranger gets some five guesses a day.
async function checkPin(userId: string, code: string): Promise<PinError | null> {
  const attempts = sql`${pin.failedAttempts} + 1`;
  const [row] = await db
    .update(pin)
    .set({
      failedAttempts: attempts,
      lockedUntil: sql`case when (${attempts}) % ${MAX_ATTEMPTS}::int = 0 then now() + case when ${attempts} = ${MAX_ATTEMPTS}::int then interval '15 minutes' else interval '1 day' end end`,
    })
    .where(and(eq(pin.userId, userId), or(isNull(pin.lockedUntil), lte(pin.lockedUntil, sql`now()`))))
    .returning({ hash: pin.hash, attempts: pin.failedAttempts, lockedUntil: pin.lockedUntil });
  if (row && (await verifyPassword({ hash: row.hash, password: secret(userId, code) }))) {
    // Misses counted since then stay counted.
    await db.update(pin).set({ failedAttempts: 0, lockedUntil: null }).where(and(eq(pin.userId, userId), eq(pin.failedAttempts, row.attempts)));
    return null;
  }
  if (row && !row.lockedUntil) return "wrongPin";
  if (row) await auditAuthEvent("auth.pin_locked", userId);
  const made = row?.attempts ?? (await db.select({ attempts: pin.failedAttempts }).from(pin).where(eq(pin.userId, userId)))[0]?.attempts ?? 0;
  return made > MAX_ATTEMPTS ? "pinLockedDay" : "pinLocked";
}

export async function openWithPin(s: Session, code: string): Promise<{ token: string } | { error: PinError }> {
  const error = await checkPin(s.user.id, code);
  return error ? { error } : { token: await unlockSession(s.session.id) };
}

// The first code. Null when there is one already: only changePin and resetPin replace it.
export async function createPin(s: Session, code: string) {
  const created = await db
    .insert(pin)
    .values({ userId: s.user.id, hash: await hashPassword(secret(s.user.id, code)) })
    .onConflictDoNothing()
    .returning({ userId: pin.userId });
  if (!created.length) return null;
  await auditAuthEvent("auth.pin_set", s.user.id);
  return unlockSession(s.session.id);
}

export async function changePin(s: Session, current: string, code: string): Promise<PinError | null> {
  const error = await checkPin(s.user.id, current);
  if (error) return error;
  await db.update(pin).set({ hash: await hashPassword(secret(s.user.id, code)), resetHash: null }).where(eq(pin.userId, s.user.id));
  await lockOthers(s.user.id, s.session.id);
  await auditAuthEvent("auth.pin_change", s.user.id);
  return null;
}

// A link for a forgotten code, to the account's own address: signing in again must not be a way around the code, as
// a shop's computer may have the seller's Google account open. False: a letter was sent less than 10 minutes ago
// (the mailbox has some 500 letters a day).
export async function sendPinReset(s: Session) {
  const token = randomBytes(32).toString("base64url");
  const [row] = await db
    .update(pin)
    .set({ resetHash: sha(token), resetSentAt: sql`now()` })
    .where(and(eq(pin.userId, s.user.id), or(isNull(pin.resetSentAt), lte(pin.resetSentAt, sql`now() - interval '10 minutes'`))))
    .returning({ userId: pin.userId });
  if (!row) return false;
  try {
    await sendEmail({
      to: s.user.email,
      subject: "Kabinet kodini tiklash / Восстановление кода кабинета",
      ...buttonLetter({
        uz: { title: "Yangi kabinet kodini qoʻying", lead: "Tugma 1 soat va bir marta ishlaydi. Buni siz soʻramagan boʻlsangiz, tugmani bosmang: kimdir kompyuteringiz yoki telefoningizda kabinetni ochmoqchi boʻlgan.", button: "Yangi kod qoʻyish" },
        ru: { title: "Задайте новый код кабинета", lead: "Кнопка работает 1 час и один раз. Если вы этого не просили, не нажимайте её: кто-то пытался открыть кабинет на вашем компьютере или телефоне.", button: "Задать новый код" },
        url: `${env.BETTER_AUTH_URL}/lock?token=${token}`,
      }),
    });
  } catch (e) {
    await db.update(pin).set({ resetHash: null, resetSentAt: null }).where(eq(pin.userId, s.user.id)); // nothing came, so the next try need not wait
    throw e;
  }
  return true;
}

// The link may be opened on another device, where nobody is signed in: it only replaces the code and opens nothing.
export async function resetPin(token: string, code: string) {
  const valid = and(eq(pin.resetHash, sha(token)), gt(pin.resetSentAt, sql`now() - interval '1 hour'`));
  const [found] = await db.select({ userId: pin.userId }).from(pin).where(valid);
  if (!found) return false;
  const hash = await hashPassword(secret(found.userId, code));
  const [done] = await db.update(pin).set({ hash, failedAttempts: 0, lockedUntil: null, resetHash: null }).where(valid).returning({ userId: pin.userId });
  if (!done) return false;
  await lockOthers(done.userId);
  await auditAuthEvent("auth.pin_reset", done.userId);
  return true;
}
