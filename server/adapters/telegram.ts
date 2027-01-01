// Telegram Bot API (https://core.telegram.org/bots/api). An error carries Telegram's own words and never the
// address of the request, because the address holds the bot's token.
export class TelegramError extends Error {
  constructor(
    readonly status: number,
    description: string,
  ) {
    super(`Telegram ${status}: ${description}`);
  }

  // The person blocked the bot, closed the account or never pressed Start in this bot.
  get gone() {
    return this.status === 403 || /chat not found/i.test(this.message);
  }
}

export async function callTelegram<T = unknown>(token: string, method: string, params: object = {}): Promise<T> {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await response.json()) as { ok: boolean; result: T; description?: string };
  if (!body.ok) throw new TelegramError(response.status, body.description ?? "");
  return body.result;
}

// A file somebody has sent to the bot; null when it is larger than `maxBytes` or not there any more.
export async function telegramFile(token: string, fileId: string, maxBytes: number) {
  const file = await callTelegram<{ file_path?: string; file_size?: number }>(token, "getFile", { file_id: fileId });
  if (!file.file_path || (file.file_size ?? 0) > maxBytes) return null;
  const response = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`, { signal: AbortSignal.timeout(10_000) });
  return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
}
