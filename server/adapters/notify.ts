import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { env } from "@/lib/env";

export type CustomerMessage = { channel: string; to: string; text: string };

// Customer reminders are queued only where a channel can deliver them (PRD I-2).
// shortcut: development only, messages go to .local/outbox like emails go to .local/mail. A real
// channel needs a Telegram bot with customer chat linking (R4, counsel review) or an SMS provider.
export const customerMessagingEnabled = () => env.NODE_ENV !== "production";

export async function deliver(message: CustomerMessage) {
  if (!customerMessagingEnabled()) throw new Error("No customer messaging provider is configured");
  const dir = join(process.cwd(), ".local", "outbox");
  await mkdir(dir, { recursive: true });
  const name = `${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 8)}.txt`;
  await writeFile(join(dir, name), `Channel: ${message.channel}\nTo: ${message.to}\n\n${message.text}\n`);
}
