// npm run check [-- --quick]: lint, typecheck and tests side by side, then the build. Prints one line
// per step, and the end of the output only for a step that failed.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { stripVTControlCharacters } from "node:util";
import { STAMP, workTree } from "./work-tree.mjs";

const quick = process.argv.includes("--quick");
const before = workTree();
rmSync(STAMP, { force: true });

// The local cluster of scripts/local-db.mjs; in the cloud and in CI the database already runs.
const listening = (port) =>
  new Promise((resolve) => {
    const socket = connect(port, "localhost").on("connect", () => resolve(true)).on("error", () => resolve(false));
    socket.on("connect", () => socket.end());
  });
if (existsSync(".local/pg") && !(await listening(5433))) spawnSync("node", ["scripts/local-db.mjs", "start"], { stdio: "inherit" });

function step(script) {
  const started = Date.now();
  return new Promise((resolve) => {
    let out = "";
    const child = spawn(`npm run -s ${script}`, { shell: true });
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (code) => {
      const lines = stripVTControlCharacters(out).trimEnd().split(/\r?\n/);
      const note = script === "test" ? lines.filter((l) => /^\s*Tests\s/.test(l)).join("").trim() : "";
      console.log(`${code ? "FAIL" : "ok  "} ${script} ${Math.round((Date.now() - started) / 1000)}s ${note}`);
      if (code) console.log(lines.slice(-60).join("\n"));
      resolve(!code);
    });
  });
}

let ok = (await Promise.all(["lint", "typecheck", "test"].map(step))).every(Boolean);
// Both typecheck and build write .next, so the build waits.
if (ok && !quick) ok = await step("build");
if (ok && !quick) {
  if (workTree() === before) {
    mkdirSync(".local", { recursive: true });
    writeFileSync(STAMP, before);
  } else console.log("Files changed during the check: run it again before a push.");
}
process.exit(ok ? 0 : 1);
