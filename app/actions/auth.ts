"use server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { createSession, destroySession } from "@/lib/auth";
import { loginSchema, registerSchema, safeNext, type FormState } from "@/lib/validators";
import { clearFailures, recordFailure, tooManyAttempts } from "@/lib/rate-limit";

// Compared against when the email is unknown, so timing doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

const echo = (form: FormData) => ({ email: String(form.get("email") ?? ""), name: String(form.get("name") ?? "") });

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: parsed.error.flatten().fieldErrors, values: echo(form) };
  const { email, password } = parsed.data;
  if (tooManyAttempts(email)) return { error: "Juda ko'p urinish. 15 daqiqadan keyin qayta urinib ko'ring.", values: echo(form) };

  const user = await db.user.findUnique({ where: { email } });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) {
    recordFailure(email);
    return { error: "Email yoki parol noto'g'ri", values: echo(form) };
  }
  clearFailures(email);
  await createSession(user.id, user.role);
  // Full page load on the client (not redirect()): the router would reuse routes cached while signed out.
  return { redirect: safeNext(form.get("next"), user.role === "ADMIN" ? "/admin" : "/account") };
}

export async function register(_: FormState, form: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: parsed.error.flatten().fieldErrors, values: echo(form) };
  const { name, email, password } = parsed.data;
  if (await db.user.findUnique({ where: { email }, select: { id: true } }))
    return { fields: { email: ["Bu email bilan hisob allaqachon bor"] }, values: echo(form) };

  const user = await db.user.create({ data: { name, email, passwordHash: await bcrypt.hash(password, 10) } });
  await createSession(user.id, user.role);
  return { redirect: safeNext(form.get("next")) };
}

export async function logout() {
  await destroySession();
}
