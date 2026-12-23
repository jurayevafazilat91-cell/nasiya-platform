// Renders components/story-phone.webp and story-coins.webp, the pictures components/story-sprites.ts
// shows where there is no WebGL. Run it again after changing the phone, the coins or their light in
// components/story-scene.ts:
//
//   npx tsx scripts/story-sprites.mts
//
// It needs Chrome with working WebGL; CHROME_PATH says where, if not in the usual place on Windows.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import sharp from "sharp";

const chrome = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const dir = mkdtempSync(join(tmpdir(), "story-sprites-"));
try {
  await build({ entryPoints: ["scripts/story-sprites.page.ts"], bundle: true, format: "iife", outfile: join(dir, "page.js"), loader: { ".webp": "empty" } });
  const page = join(dir, "page.html");
  writeFileSync(page, `<!doctype html><body><script src="page.js"></script>`);
  const html = execFileSync(chrome, ["--headless=new", `--user-data-dir=${join(dir, "profile")}`, "--dump-dom", pathToFileURL(page).href], {
    maxBuffer: 2 ** 28,
    encoding: "utf8",
  });
  const sheets = html.match(/(?<=data:image\/png;base64,)[\w+/=]+/g);
  if (sheets?.length !== 2) throw new Error("Chrome did not render both sheets: check that WebGL works in it");
  for (const [i, name] of ["phone", "coins"].entries()) {
    const { size, width, height } = await sharp(Buffer.from(sheets[i], "base64")).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toFile(`components/story-${name}.webp`);
    console.log(`story-${name}.webp ${width}x${height} ${Math.round(size / 1024)} KB`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
