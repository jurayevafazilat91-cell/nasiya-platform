// OpenNext links folders while it packs, and Windows allows symbolic links only in Developer Mode. Loaded
// by scripts/release.ts on Windows: a refused link to a folder becomes a junction, to a file a copy.
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";

const link = fs.symlinkSync;
fs.symlinkSync = (target, at, type) => {
  try {
    return link(target, at, type);
  } catch (error) {
    if (error.code !== "EPERM") throw error;
    const full = path.resolve(path.dirname(at), target);
    if (fs.statSync(full).isDirectory()) return link(full, at, "junction");
    fs.copyFileSync(full, at);
  }
};
syncBuiltinESMExports();
