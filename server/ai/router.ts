import { TASKS } from "@/server/ai/config";
import { connect, type Prompt, ProviderError } from "@/server/ai/providers";

export type AiResult = { ok: true; text: string; model: string } | { ok: false; error: "off" | "failed" };

// A provider that refused is left alone for a while. Memory is enough: one Durable Object serves every store, and
// forgetting this costs one wasted request.
const restingUntil = new Map<string, number>();
const REST_MS: Record<number, number> = { 401: 3_600_000, 402: 3_600_000, 403: 600_000, 429: 90_000 };

// Asks the task's models in turn until one gives a text that `accept` takes, within the task's time. Never throws:
// every caller has something to show without an answer. Logs hold no prompt and no answer.
export async function callAi(task: keyof typeof TASKS, prompt: Omit<Prompt, "maxTokens">, accept: (text: string) => boolean): Promise<AiResult> {
  const { budgetMs, maxTokens, chain } = TASKS[task];
  const deadline = Date.now() + budgetMs;
  let connected = false;
  for (const model of chain) {
    const ask = connect(model);
    if (!ask) continue;
    connected = true;
    if ((restingUntil.get(model.provider) ?? 0) > Date.now()) continue;
    const left = deadline - Date.now();
    if (left <= 0) break;
    const started = Date.now();
    const log = (status: string) => console.log(JSON.stringify({ ai: task, model: model.id, status, ms: Date.now() - started }));
    try {
      const answer = await ask({ ...prompt, maxTokens }, AbortSignal.timeout(Math.min(model.timeoutMs, left)));
      const text = typeof answer === "string" ? answer.trim() : "";
      if (text && accept(text)) {
        log("ok");
        return { ok: true, text, model: model.id };
      }
      log(text ? "refused" : "empty");
    } catch (e) {
      const status = e instanceof ProviderError ? e.status : 0;
      log(status ? String(status) : (e as Error).name);
      const rest = REST_MS[status];
      if (rest) restingUntil.set(model.provider, Date.now() + ((e as ProviderError).retryAfterMs ?? rest));
      // Our own request is wrong: the next model would only hide it.
      if (status === 400) break;
    }
  }
  return { ok: false, error: connected ? "failed" : "off" };
}
