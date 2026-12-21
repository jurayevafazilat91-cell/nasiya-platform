import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { env } from "@/lib/env";

export type Email = { to: string; subject: string; text: string };

// Development and tests: each message becomes a file in .local/mail, so links and tokens never
// reach logs. shortcut: no production provider yet; add one before the pilot (gate G1).
export async function sendEmail(email: Email) {
  if (env.NODE_ENV === "production") throw new Error("No email provider is configured");
  const dir = join(process.cwd(), ".local", "mail");
  await mkdir(dir, { recursive: true });
  const name = `${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 8)}.txt`;
  await writeFile(join(dir, name), `To: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n`);
}
