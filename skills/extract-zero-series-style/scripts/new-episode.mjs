#!/usr/bin/env node
// Scaffold a new episode from the template.
//   node new-episode.mjs <target-dir> [--series "从零开始理解 X"] [--episode "第一期"] [--subtitle "…"]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith("--"));
if (!target) {
  console.error('usage: node new-episode.mjs <target-dir> [--series "…"] [--episode "第一期"] [--subtitle "…"]');
  process.exit(1);
}
const opt = (name) => {
  const i = args.indexOf("--" + name);
  return i >= 0 ? args[i + 1] : undefined;
};
const dest = path.resolve(target);
if (fs.existsSync(dest) && fs.readdirSync(dest).length) {
  console.error(`${dest} already exists and is not empty`);
  process.exit(1);
}
fs.cpSync(path.join(here, "..", "template"), dest, { recursive: true });

const name = path.basename(dest);
const sp = path.join(dest, "script.json");
const script = JSON.parse(fs.readFileSync(sp, "utf8"));
for (const k of ["series", "episode", "subtitle"]) if (opt(k)) script[k] = opt(k);
const t = script.scenes.find((s) => s.id === "title");
if (t) {
  t.lines[0].cap = `${script.series} · ${script.episode}`;
  t.lines[0].say = `${script.series}，${script.episode}。`;
  t.lines[1].cap = script.subtitle;
  t.lines[1].say = script.subtitle.replace(/[：:]/g, "，") + "。";
}
fs.writeFileSync(sp, JSON.stringify(script, null, 2) + "\n");
for (const f of ["meta.json", "package.json"]) {
  const p = path.join(dest, f);
  fs.writeFileSync(p, fs.readFileSync(p, "utf8").replaceAll("zero-series-episode", name));
}
console.log(`created ${dest}\nnext: edit script.json, add one compositions/<scene>.html per scene, then  node scripts/build.mjs`);
