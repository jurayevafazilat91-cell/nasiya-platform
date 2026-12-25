// PreToolUse hook (.claude/settings.json), on the owner's computer only: Claude Project cloud threads do
// not run repository hooks. Saves tokens on big files and stops a push of code that was not checked.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { relative } from "node:path";
import { STAMP, workTree } from "../../scripts/work-tree.mjs";

const { tool_name: tool, tool_input: input } = JSON.parse(readFileSync(0, "utf8"));
process.chdir(process.env.CLAUDE_PROJECT_DIR ?? ".");

function reason() {
  if (tool === "Read" && !input.offset && !input.limit) {
    const file = relative(process.cwd(), input.file_path).replaceAll("\\", "/");
    if (/^messages\/\w+\.json$/.test(file)) return "Big file. Use: npm run i18n -- get <text>, or npm run i18n -- set <key> <uz> <ru>.";
    if (file === "package-lock.json") return "Big file. Use: npm ls <package>, or read a line range.";
    if (file.startsWith("docs/archive/")) return "Archived: docs/CONTEXT.md has what is true today. If the owner asked for this file, read a line range.";
  }
  if (tool === "Bash" && /\bgit\s+(-\S+\s+)*push\b/.test(input.command)) {
    const changed = execFileSync("git", ["diff", "--name-only", "origin/platform/foundation"], { encoding: "utf8" }).split("\n").filter(Boolean);
    if (changed.every((f) => f.endsWith(".md"))) return;
    if (!existsSync(STAMP) || readFileSync(STAMP, "utf8") !== workTree()) return "This code was not checked. Run npm run check (all steps pass), then push without changing files.";
  }
}

const why = reason();
if (why) {
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: why } }));
}
