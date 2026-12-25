import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { env } from "@/lib/env";
import { deliver, type Email } from "@/server/adapters/smtp";

export type { Email };

// Production: the mail server of SMTP_URL (DECISIONS D-032). Development and tests: each message becomes
// a file in .local/mail, so links and tokens never reach logs.
export async function sendEmail(email: Email) {
  if (env.SMTP_URL) return deliver(env.SMTP_URL, email);
  if (env.NODE_ENV === "production") throw new Error("No email provider is configured");
  const dir = join(process.cwd(), ".local", "mail");
  await mkdir(dir, { recursive: true });
  const name = `${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 8)}.txt`;
  await writeFile(join(dir, name), `To: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n`);
}
