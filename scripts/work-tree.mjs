// The git tree id of everything in the folder now, committed or not. `npm run check` stores it after a
// pass and .claude/hooks/guard.mjs compares it before a push: same id = exactly this code was checked.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const STAMP = ".local/check-ok";

export function workTree() {
  const git = (args, env = {}) =>
    execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, ...env } }).trim();
  const dir = mkdtempSync(join(tmpdir(), "work-tree-"));
  try {
    // A copy of the index, so the real one (what is staged) stays as it is.
    const index = join(dir, "index");
    copyFileSync(git(["rev-parse", "--git-path", "index"]), index);
    git(["add", "-A"], { GIT_INDEX_FILE: index });
    return git(["write-tree"], { GIT_INDEX_FILE: index });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
