// Interface text in both languages without opening the two big files:
//   npm run i18n -- get customers.delete      keys and texts that contain the words
//   npm run i18n -- set customers.note "Izoh" "Примечание" [key uz ru ...]
//   npm run i18n -- rm customers.note
import { readFileSync, writeFileSync } from "node:fs";

const LOCALES = ["uz", "ru"];
const file = (locale) => `messages/${locale}.json`;
const data = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(readFileSync(file(l), "utf8"))]));
const flat = (obj, prefix = "") =>
  Object.entries(obj).flatMap(([k, v]) => (typeof v === "object" ? flat(v, `${prefix}${k}.`) : [[`${prefix}${k}`, v]]));
const fail = (message) => {
  console.error(message);
  process.exit(1);
};
const placeholders = (text) => [...new Set(text.match(/\{\s*\w+/g)?.map((p) => p.replace(/\W/g, "")) ?? [])].sort().join();

function parentOf(root, key) {
  const path = key.split(".");
  const last = path.pop();
  let node = root;
  for (const part of path) {
    if (!Object.hasOwn(node, part)) node[part] = {};
    node = node[part];
    if (typeof node !== "object") fail(`${key}: "${part}" is a text, not a group`);
  }
  return [node, last];
}

const [command, ...args] = process.argv.slice(2);
if (command === "get" && args.length) {
  const query = args.join(" ").toLowerCase();
  const ru = new Map(flat(data.ru));
  const hits = flat(data.uz).filter(([k, v]) => `${k}\n${v}\n${ru.get(k)}`.toLowerCase().includes(query));
  for (const [k, v] of hits.slice(0, 60)) console.log(`${k}\n  uz: ${v}\n  ru: ${ru.get(k)}`);
  console.log(hits.length > 60 ? `${hits.length} found, 60 shown: search for something narrower` : `${hits.length} found`);
} else if (command === "set" && args.length && args.length % 3 === 0) {
  for (let i = 0; i < args.length; i += 3) {
    const [key, uz, ru] = args.slice(i, i + 3);
    if (/[A-Za-z]'[A-Za-z]/.test(uz)) fail(`${key}: write oʻ, gʻ and ʼ in Uzbek, not the ASCII apostrophe`);
    if (placeholders(uz) !== placeholders(ru)) fail(`${key}: the placeholders differ (${placeholders(uz)} / ${placeholders(ru)})`);
    for (const [locale, text] of [["uz", uz], ["ru", ru]]) {
      const [node, last] = parentOf(data[locale], key);
      if (typeof node[last] === "object") fail(`${key} is a group of texts`);
      node[last] = text;
    }
  }
} else if (command === "rm" && args.length) {
  for (const key of args) {
    for (const locale of LOCALES) {
      const [node, last] = parentOf(data[locale], key);
      if (typeof node[last] !== "string") fail(`${key}: no such text`);
      delete node[last];
    }
  }
} else fail('usage: npm run i18n -- get <text> | set <key> "<uz>" "<ru>" [...] | rm <key> [...]');

if (command !== "get") {
  for (const l of LOCALES) writeFileSync(file(l), `${JSON.stringify(data[l], null, 2)}\n`);
  console.log(`${command === "set" ? args.length / 3 : args.length} saved in both languages`);
}
