// npm run cloudflare:secrets: run once by the owner, in their own terminal, after `npx wrangler login`.
// Asks for the Neon connection string, prepares that database and gives the Worker its secrets.
// Nothing is printed or written to disk. Running it again makes new secrets, which signs everybody out.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { prepareDatabase } from "../db/prepare";

function askHidden(question: string) {
  process.stdout.write(question);
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const lines = createInterface({ input: process.stdin, output: silent, terminal: process.stdin.isTTY });
  return new Promise<string>((resolve) => lines.once("line", (line) => (lines.close(), console.log(), resolve(line.trim()))));
}

async function main() {
  const answer = await askHidden("Neon connection string (postgresql://...), Enter: ");
  const url = new URL(answer.replace(/^psql\s+/, "").replace(/^['"]|['"]$/g, ""));
  if (!/^postgres(ql)?:$/.test(url.protocol) || !url.hostname.endsWith(".neon.tech")) throw new Error("This is not a Neon connection string.");
  // The app keeps its own small pool; migrations need a direct connection.
  url.hostname = url.hostname.replace("-pooler.", ".");
  url.search = "?sslmode=verify-full";

  const secrets = {
    DATABASE_URL: await prepareDatabase(url.toString(), randomBytes(24).toString("hex")),
    BETTER_AUTH_SECRET: randomBytes(32).toString("base64"),
    CRON_SECRET: randomBytes(32).toString("hex"),
  };
  console.log("Database ready. Saving the secrets in Cloudflare...");
  const { status } = spawnSync("npx wrangler secret bulk", { shell: true, input: JSON.stringify(secrets), stdio: ["pipe", "inherit", "inherit"] });
  if (status) throw new Error("Cloudflare did not take the secrets.");
  console.log("Done.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Failed");
  process.exit(1);
});
