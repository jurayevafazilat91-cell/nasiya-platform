// npm run google:setup: run by the owner, in their own terminal, after `npx wrangler login`. Asks for the OAuth
// client made in Google Cloud and gives it to the live site. Nothing secret is printed or written to disk.
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { askHidden } from "./ask";

async function main() {
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  const id = (await lines.question("Client ID: ")).trim();
  lines.close();
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) throw new Error("Bu Client ID emas: u .apps.googleusercontent.com bilan tugaydi.");
  const secret = await askHidden("Client secret (yozganda ko'rinmaydi), keyin Enter: ");
  if (!/^GOCSPX-[\w-]+$/.test(secret)) throw new Error("Bu Client secret emas: u GOCSPX- bilan boshlanadi.");

  const { status } = spawnSync("npx wrangler secret bulk", { shell: true, input: JSON.stringify({ GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret }), stdio: ["pipe", "ignore", "inherit"] });
  if (status) throw new Error("Cloudflare qabul qilmadi.");
  console.log("Tayyor.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Xato");
  process.exit(1);
});
