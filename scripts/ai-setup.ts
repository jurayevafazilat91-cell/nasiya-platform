// npm run ai:setup: run by the owner, in their own terminal, after `npx wrangler login`. Gives the live site the
// keys of the assistant's free models. Nothing secret is printed or written to disk.
import { spawnSync } from "node:child_process";
import { askHidden } from "./ask";

async function main() {
  const groq = await askHidden("Groq kaliti (gsk_..., yozganda ko'rinmaydi; yo'q bo'lsa bo'sh qoldiring), keyin Enter: ");
  if (groq && !/^gsk_\w{20,}$/.test(groq)) throw new Error("Bu Groq kaliti emas: u gsk_ bilan boshlanadi.");
  const gemini = await askHidden("Gemini kaliti (yozganda ko'rinmaydi; yo'q bo'lsa bo'sh qoldiring), keyin Enter: ");
  if (gemini && !/^[\w.-]{30,}$/.test(gemini)) throw new Error("Bu Gemini kaliti emas.");
  // An empty value would stop the whole site at startup (lib/env.ts), so only what was given is sent.
  const secrets = { ...(groq && { GROQ_API_KEY: groq }), ...(gemini && { GEMINI_API_KEY: gemini }) };
  if (!Object.keys(secrets).length) throw new Error("Hech qanday kalit kiritilmadi.");

  const { status } = spawnSync("npx wrangler secret bulk", { shell: true, input: JSON.stringify(secrets), stdio: ["pipe", "ignore", "inherit"] });
  if (status) throw new Error("Cloudflare qabul qilmadi.");
  console.log("Tayyor.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Xato");
  process.exit(1);
});
