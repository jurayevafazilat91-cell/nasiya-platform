// Models and the order they are asked in (DECISIONS D-045). All free, so none of this is a promise: names and
// limits were read from the providers' public pages on 2026-12-29 and may change without notice.
type Model = {
  provider: "groq" | "gemini" | "workers";
  id: string;
  timeoutMs: number;
  source: string;
};

// 10 requests a minute, 100 a day, 8 000 tokens a minute, for all stores together.
const QWEN: Model = { provider: "groq", id: "qwen/qwen3.8-27b", timeoutMs: 5_000, source: "https://console.groq.com/docs/rate-limits" };
// The free tier trains on what it gets, people may read it, and it forbids personal data. So it never gets what a
// person typed, only figures without names.
export const FLASH_LITE: Model = { provider: "gemini", id: "gemini-3.5-flash-lite", timeoutMs: 5_000, source: "https://ai.google.dev/gemini-api/docs/pricing" };
// 10 000 neurons a day, some 400 short answers (about 20 each, tried on 2026-12-29). Needs no key.
const LLAMA: Model = { provider: "workers", id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", timeoutMs: 8_000, source: "https://developers.cloudflare.com/workers-ai/platform/pricing/" };
// Reads pictures; about 6 neurons for a receipt, and 16 of 16 synthetic ones right (2026-12-29).
const GEMMA: Model = { provider: "workers", id: "@cf/google/gemma-4-26b-a4b-it", timeoutMs: 12_000, source: "https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/" };
// Reads a page of small print, where Gemma loses zeros and words: quantities and prices right in all 53 rows of 6
// synthetic documents (2027-01-02). About 100 neurons for two rows and 400 for twenty, in 4 to 42 seconds.
const QWEN_PAGE: Model = { provider: "workers", id: "@cf/qwen/qwen3.8-27b", timeoutMs: 80_000, source: "https://developers.cloudflare.com/workers-ai/models/qwen3.8-27b/" };

// The same model for words: 0.5 to 3 seconds and some 30 neurons an answer.
const QWEN_WORKERS: Model = { ...QWEN_PAGE, timeoutMs: 8_000 };

export const TASKS = {
  // Words of a person: only providers that neither train on them nor keep them (D-045).
  chat: { budgetMs: 14_000, maxTokens: 500, chain: [QWEN, LLAMA] },
  // A customer reads the answer without the seller beside them: Llama's Uzbek is too poor for that (D-056).
  customer: { budgetMs: 14_000, maxTokens: 300, chain: [QWEN, QWEN_WORKERS] },
  // A receipt shows names and parts of card numbers, so it stays with Cloudflare, where the site itself runs (D-049).
  receipt: { budgetMs: 12_000, maxTokens: 200, chain: [GEMMA] },
  // A supplier's document has names, tax numbers and bank accounts on it: with Cloudflare only, as a receipt (D-055).
  goods: { budgetMs: 80_000, maxTokens: 4_000, chain: [QWEN_PAGE] },
} satisfies Record<string, { budgetMs: number; maxTokens: number; chain: Model[] }>;

export type { Model };
