import { answerTelegram } from "@/server/services/telegram";

// Telegram's webhook of a store's bot (DECISIONS D-035), set by connectBot. Anyone without the secret gets a 404.
export async function POST(request: Request, { params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const answer = await answerTelegram(tenantId, request.headers.get("x-telegram-bot-api-secret-token") ?? "", await request.json().catch(() => null));
  return answer ? Response.json(answer) : new Response("Not found", { status: 404 });
}
