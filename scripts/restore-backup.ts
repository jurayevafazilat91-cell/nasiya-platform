// npm run backup:restore -- <daily/... key in the bucket, or a .cms file>: the restore drill, on the owner's
// computer. Opens the backup with .local/backup/backup-key.pem, restores it into the local database
// nasiya_restore (made anew, dropped at the end) and compares every table with the live one, which it only reads.
// For a real loss: RESTORE_TO=<schema owner's address of an empty database>; all of it is restored or nothing.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rootCertificates } from "node:tls";
import { Client } from "pg";

const DIR = ".local/backup";
const DUMP = join(DIR, "restore.dump");
const SQL = join(DIR, "restore.sql");
const CA = join(DIR, "ca.pem");
const WINDOWS_PG = "C:/Program Files/PostgreSQL/18/bin";
const pg = (tool: string) => (existsSync(WINDOWS_PG) ? join(WINDOWS_PG, tool) : tool);

function run(command: string, args: string[]) {
  const { status, stdout, stderr, error } = spawnSync(command, args, { encoding: "utf8", maxBuffer: 1 << 28 });
  if (status) throw new Error(`${command} failed\n${stderr.slice(0, 2000)}`);
  if (error) throw error;
  return stdout;
}

// Rows and a hash of their contents per table. Reads in one snapshot, so a sale made meanwhile cannot split it.
async function fingerprint(url: string) {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("SET timezone = 'UTC'");
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const { rows } = await client.query<{ name: string }>(
      "SELECT format('%I.%I', schemaname, tablename) AS name FROM pg_tables WHERE schemaname IN ('public', 'archive', 'drizzle') ORDER BY 1",
    );
    const tables = new Map<string, string>();
    for (const { name } of rows) {
      const { rows: [r] } = await client.query(`SELECT count(*) AS n, coalesce(md5(string_agg(t::text, '|' ORDER BY t::text)), '-') AS hash FROM ${name} t`);
      tables.set(name, `${r.n} rows ${r.hash}`);
    }
    return tables;
  } finally {
    await client.end();
  }
}

async function main() {
  const source = process.argv[2];
  if (!source) throw new Error("Which backup? For example: npm run backup:restore -- daily/2026-12-25T221700.cms");
  process.loadEnvFile(".env.local");
  let file = source;
  if (!existsSync(source)) {
    file = join(DIR, "download.cms");
    const { status } = spawnSync(`npx wrangler r2 object get "nasiya-backup/${source}" --remote -J eu --file "${file}"`, { shell: true, stdio: "ignore" });
    if (status) throw new Error("The backup was not downloaded: is the key right, and is wrangler signed in?");
  }
  const local = new URL(process.env.TEST_ADMIN_DATABASE_URL!);
  if (local.hostname !== "localhost" && local.hostname !== "127.0.0.1") throw new Error("The drill restores only into the local cluster.");
  const inCluster = async (...statements: string[]) => {
    const client = new Client({ connectionString: local.toString() });
    await client.connect();
    for (const statement of statements) await client.query(statement);
    await client.end();
  };
  const drop = "DROP DATABASE IF EXISTS nasiya_restore WITH (FORCE)";
  const at = (url: string) => Object.assign(new URL(url), { pathname: "/nasiya_restore" }).toString();

  try {
    run("openssl", ["cms", "-decrypt", "-binary", "-inform", "DER", "-in", file, "-inkey", join(DIR, "backup-key.pem"), "-out", DUMP]);
    // Neon adds two things that no other PostgreSQL accepts: a column option of its own and default
    // privileges of its role cloud_admin. A row of data never starts like these lines: it starts with an id.
    const sql = run(pg("pg_restore"), ["--no-owner", "-f", "-", DUMP]);
    writeFileSync(SQL, sql.replace(/^ALTER TABLE ONLY \S+ ALTER COLUMN \S+ SET \(pg_attver=\d+\);\r?\n/gm, "").replace(/^ALTER DEFAULT PRIVILEGES FOR ROLE cloud_admin .*\r?\n/gm, ""));
    const load = (url: string) => run(pg("psql"), ["-q", "-1", "-v", "ON_ERROR_STOP=1", "-d", url, "-f", SQL]);

    if (process.env.RESTORE_TO) {
      // psql does not know where Windows keeps the root certificates that Neon's address has to be checked with.
      writeFileSync(CA, rootCertificates.join("\n"));
      process.env.PGSSLROOTCERT = CA;
      load(process.env.RESTORE_TO);
      return console.log("Restored.");
    }
    await inCluster(drop, "CREATE DATABASE nasiya_restore OWNER nasiya_owner");
    // As the schema owner, like a real restore.
    load(at(process.env.TEST_MIGRATION_DATABASE_URL!));
    await compare(at(local.toString()));
  } finally {
    for (const path of [DUMP, SQL, CA, join(DIR, "download.cms")]) rmSync(path, { force: true });
    if (!process.env.RESTORE_TO) await inCluster(drop);
  }
}

async function compare(copy: string) {
  const live = await fingerprint(process.env.COMPARE_URL ?? readFileSync(".local/neon-backup.url", "utf8").trim());
  const restored = await fingerprint(copy);
  const names = [...new Set([...live.keys(), ...restored.keys()])];
  const different = names.filter((name) => live.get(name) !== restored.get(name));
  for (const name of different) console.log(`differs: ${name}\n  live     ${live.get(name)}\n  restored ${restored.get(name)}`);
  const rows = [...restored.values()].reduce((sum, value) => sum + Number.parseInt(value), 0);
  console.log(`Restored ${restored.size} tables, ${rows} rows; ${names.length - different.length} of ${names.length} tables equal the live database.`);
  if (different.length) throw new Error("Tables differ. Expected only for what changed on the site after the backup.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Failed");
  process.exit(1);
});
