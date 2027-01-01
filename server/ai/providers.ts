import { getCloudflareContext } from "@opennextjs/cloudflare";
import { env } from "@/lib/env";
import type { Model } from "@/server/ai/config";

// image: a data URL; only Workers AI is given one.
export type Prompt = { system: string; user: string; maxTokens: number; image?: string };

// A provider's refusal. The message is for the log only: a status, never the provider's text, which may repeat
// the prompt or a part of the key.
export class ProviderError extends Error {
  constructor(
    readonly status: number,
    readonly retryAfterMs?: number,
  ) {
    super(`status ${status}`);
  }
}

async function post(url: string, headers: Record<string, string>, body: object, signal: AbortSignal) {
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal });
  if (response.ok) return response.json();
  // Google answers 400 also to a wrong key (elsewhere a 401) and to a country or an account it does not serve (a 403);
  // Groq to a model it has retired (a 404).
  const reason = response.status === 400 ? await response.text() : "";
  const status = reason.includes("API_KEY_INVALID") ? 401 : reason.includes("FAILED_PRECONDITION") ? 403 : reason.includes("model_decommissioned") ? 404 : response.status;
  const seconds = Number(response.headers.get("retry-after"));
  throw new ProviderError(status, seconds > 0 ? seconds * 1000 : undefined);
}

type WorkersAi = { run(model: string, input: object): Promise<{ response?: unknown; choices?: { message?: { content?: unknown } }[] }> };
function workersAi() {
  try {
    return (getCloudflareContext().env as { AI?: WorkersAi }).AI;
  } catch {
    return undefined; // not on Cloudflare: development, tests, the old Render site
  }
}

// How to ask a model, or null when its provider is not connected.
export function connect(model: Model): ((prompt: Prompt, signal: AbortSignal) => Promise<unknown>) | null {
  if (model.provider === "groq") {
    const key = env.GROQ_API_KEY;
    if (!key) return null;
    return async ({ system, user, maxTokens }, signal) => {
      const messages = [{ role: "system", content: system }, { role: "user", content: user }];
      const body = { model: model.id, messages, max_tokens: maxTokens, temperature: 0.2, reasoning_effort: "none" };
      const json = (await post("https://api.groq.com/openai/v1/chat/completions", { authorization: `Bearer ${key}` }, body, signal)) as { choices?: { message?: { content?: unknown } }[] };
      return json.choices?.[0]?.message?.content;
    };
  }
  if (model.provider === "gemini") {
    const key = env.GEMINI_API_KEY;
    if (!key) return null;
    return async ({ system, user, maxTokens }, signal) => {
      const body = {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { maxOutputTokens: maxTokens, thinkingConfig: { thinkingLevel: "minimal" } },
      };
      const json = (await post(`https://generativelanguage.googleapis.com/v1beta/models/${model.id}:generateContent`, { "x-goog-api-key": key }, body, signal)) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
      return json.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? "").join("");
    };
  }
  const ai = workersAi();
  if (!ai) return null;
  return async ({ system, user, maxTokens, image }, signal) => {
    const content = image ? [{ type: "image_url", image_url: { url: image } }, { type: "text", text: user }] : user;
    // Gemma and Qwen would think first, and Llama does not know the word.
    const options = { temperature: image ? 0 : 0.2, ...(!model.id.includes("llama") && { chat_template_kwargs: { enable_thinking: false } }) };
    const run = ai.run(model.id, { messages: [{ role: "system", content: system }, { role: "user", content }], max_tokens: maxTokens, ...options }).catch((e: Error) => {
      // 4006: the day's free neurons are used up; they come back at 00:00 UTC.
      throw /4006|neurons/i.test(e.message) ? new ProviderError(429, 3_600_000) : new ProviderError(500);
    });
    const late = new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
    const { response, choices } = await Promise.race([run, late]);
    return response ?? choices?.[0]?.message?.content;
  };
}
