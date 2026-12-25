import { createInterface } from "node:readline";
import { Writable } from "node:stream";

// Reads one line without showing it: for secrets.
export function askHidden(question: string) {
  process.stdout.write(question);
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const lines = createInterface({ input: process.stdin, output: silent, terminal: process.stdin.isTTY });
  return new Promise<string>((resolve) => lines.once("line", (line) => (lines.close(), console.log(), resolve(line.trim()))));
}
