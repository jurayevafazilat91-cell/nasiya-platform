// npm run release: puts the merged code on the live site (docs/DEPLOYMENT_AND_OPERATIONS.md, "Release").
// CI runs it after every merge. Builds, applies the migrations, deploys. By hand it needs `npx wrangler login`
// and the schema owner's address of the live database, in NEON_OWNER_URL or .local/neon-owner.url. `-- --build` only builds and checks the package.
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { runMigrations } from "../db/migrate";

const PACKAGE = ".open-next";
const LOG = ".local/release-build.log";
const git = (args: string) => execSync(`git ${args}`, { encoding: "utf8" }).trim();

function build() {
  const links = process.platform === "win32" ? { NODE_OPTIONS: "--import ./scripts/windows-links.mjs" } : {};
  // The build runs the code of every package, so it does not get the keys of the live site.
  const placeholders = { CLOUDFLARE_API_TOKEN: undefined, NEON_OWNER_URL: undefined, DATABASE_URL: "postgres://build@localhost/none", BETTER_AUTH_SECRET: "only-for-the-build-0000000000000000", BETTER_AUTH_URL: "http://localhost:3000" };
  mkdirSync(".local", { recursive: true });
  try {
    execSync(`npx opennextjs-cloudflare build > ${LOG} 2>&1`, { env: { ...process.env, ...placeholders, ...links } });
  } catch {
    throw new Error(`${readFileSync(LOG, "utf8").trimEnd().split("\n").slice(-60).join("\n")}\nThe build failed: ${LOG}`);
  }
  // OpenNext copies the values of local .env files into the package. The live site has its own.
  writeFileSync(join(PACKAGE, "cloudflare/next-env.mjs"), "export const production = {};\nexport const development = {};\nexport const test = {};\n");
  if (!existsSync(".env.local")) return;
  const secrets = Object.entries(parseEnv(readFileSync(".env.local", "utf8"))).filter(([, value]) => value && value.length > 20 && !value.startsWith("http"));
  for (const entry of readdirSync(PACKAGE, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.startsWith(".env")) continue;
    const text = readFileSync(join(entry.parentPath, entry.name), "utf8");
    const found = secrets.find(([, value]) => text.includes(value!));
    if (found) throw new Error(`${found[0]} from .env.local is in the package: ${join(entry.parentPath, entry.name)}`);
  }
}

async function main() {
  const buildOnly = process.argv.includes("--build");
  if (!buildOnly) {
    git("fetch -q origin platform/foundation");
    if (git("status --porcelain") || git("rev-parse HEAD") !== git("rev-parse origin/platform/foundation")) throw new Error("Release only what is merged: switch to an up-to-date platform/foundation without changes.");
  }
  build();
  console.log("Package ready.");
  if (buildOnly) return;
  await runMigrations((process.env.NEON_OWNER_URL ?? readFileSync(".local/neon-owner.url", "utf8")).trim());
  console.log("Database ready.");
  execSync(`npx wrangler deploy --message ${git("rev-parse --short HEAD")}`, { stdio: "inherit" });
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Failed");
  process.exit(1);
});
