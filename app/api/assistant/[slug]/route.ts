import { getLocale } from "next-intl/server";
import { z } from "zod";
import { requireMember } from "@/server/auth/session";
import { askAssistant } from "@/server/services/assistant";
import { ServiceError } from "@/server/services/context";

const input = z.object({ question: z.string().trim().min(1).max(300) });

// A free question to Tally AI. Not a server action: those wait for each other, and a slow model would hold up a
// payment taken on the page beside.
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const actor = await requireMember((await params).slug);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "failed" }, { status: 400 });
  try {
    const result = await askAssistant(actor, parsed.data.question, (await getLocale()) === "ru" ? "ru" : "uz");
    return Response.json(result.ok ? { text: result.text, agreements: result.agreements } : { error: result.error });
  } catch (e) {
    if (e instanceof ServiceError) return Response.json({ error: "limit" }, { status: 429 });
    throw e;
  }
}
