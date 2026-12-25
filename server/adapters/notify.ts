import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { env } from "@/lib/env";

export type CustomerMessage = { channel: string; to: string; text: string };

// SMS reminders; Telegram is server/adapters/telegram.ts.
// shortcut: development only, messages go to .local/outbox like emails go to .local/mail. Real SMS
// needs a provider, which costs money.
export const smsEnabled = () => env.NODE_ENV !== "production";

export async function deliver(message: CustomerMessage) {
  if (!smsEnabled()) throw new Error("No SMS provider is configured");
  const dir = join(process.cwd(), ".local", "outbox");
  await mkdir(dir, { recursive: true });
  const name = `${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 8)}.txt`;
  await writeFile(join(dir, name), `Channel: ${message.channel}\nTo: ${message.to}\n\n${message.text}\n`);
}
