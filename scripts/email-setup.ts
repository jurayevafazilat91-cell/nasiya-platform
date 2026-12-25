// npm run email:setup: run by the owner, in their own terminal, after `npx wrangler login`. Asks for the Gmail
// address and its app password, sends a test letter and only then gives the live site its SMTP_URL.
// Nothing secret is printed or written to disk.
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { deliver } from "../server/adapters/smtp";
import { askHidden } from "./ask";

async function main() {
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  const user = (await lines.question("Gmail manzili: ")).trim().toLowerCase();
  lines.close();
  if (!/^[a-z0-9.]+@gmail\.com$/.test(user)) throw new Error("Bu Gmail manzili emas.");
  const password = (await askHidden("Ilova paroli (16 harf, yozganda ko'rinmaydi), keyin Enter: ")).replace(/\s/g, "");
  if (!/^[a-z]{16}$/.test(password)) throw new Error("Ilova paroli 16 ta lotin harfidan iborat bo'ladi. Oddiy Gmail paroli to'g'ri kelmaydi.");

  const url = `smtps://${encodeURIComponent(user)}:${password}@smtp.gmail.com`;
  console.log("Sinov xati yuborilmoqda...");
  await deliver(url, { to: user, subject: "Nasiya Platform: sinov xati", text: "Pochta ulandi. Sayt endi shu manzildan xat yuboradi.\n" });
  console.log("Xat ketdi. Endi saytga ulanmoqda...");
  const { status } = spawnSync("npx wrangler secret put SMTP_URL", { shell: true, input: url, stdio: ["pipe", "ignore", "inherit"] });
  if (status) throw new Error("Cloudflare qabul qilmadi.");
  console.log("Tayyor.");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Xato";
  console.error(message === "SMTP sign-in: 535" ? "Google parolni qabul qilmadi. Ilova parolini qayta nusxalang." : message);
  process.exit(1);
});
