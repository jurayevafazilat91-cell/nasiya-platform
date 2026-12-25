// Takes the nightly backup from .github/workflows/backup.yml into a private bucket. It can only add: whoever
// holds BACKUP_SECRET cannot read, replace or delete a backup. Old ones expire by the bucket's lifecycle rules.
import { createHash, timingSafeEqual } from "node:crypto";

type Env = { BACKUPS: R2Bucket; BACKUP_SECRET: string };

const digest = (s: string) => createHash("sha256").update(s).digest();

export default {
  async fetch(request, env) {
    const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
    if (request.method !== "PUT" || !env.BACKUP_SECRET || !timingSafeEqual(digest(given), digest(env.BACKUP_SECRET))) return new Response("Not found", { status: 404 });

    // shortcut: held in memory (128 MB) and limited to 100 MB by the free plan; upload in parts before the dump grows to that.
    const body = await request.arrayBuffer();
    const sha256 = request.headers.get("x-sha256") ?? "";
    if (!body.byteLength || !sha256) return new Response("Empty", { status: 400 });

    const now = new Date().toISOString();
    const add = (key: string) => env.BACKUPS.put(key, body, { sha256, onlyIf: new Headers({ "if-none-match": "*" }) });
    const daily = `daily/${now.slice(0, 19).replaceAll(":", "")}.cms`;
    if (!(await add(daily))) return new Response("Exists", { status: 409 });
    // The first backup of a month is also that month's.
    await add(`monthly/${now.slice(0, 7)}.cms`);
    return new Response(`${daily}\n`);
  },
} satisfies ExportedHandler<Env>;
