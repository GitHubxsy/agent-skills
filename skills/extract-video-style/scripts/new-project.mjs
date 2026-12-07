#!/usr/bin/env node
// Start a project: a new style kit from the neutral starter, or a new film from an existing kit.
//   node new-project.mjs <target-dir>                      neutral starter (to build a style kit in)
//   node new-project.mjs <target-dir> --from <kit-dir>     a new film in an extracted style
//   options: --portrait (1080x1920 starter), --size 1920x1080, --fps 30
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf("--" + name);
  return i >= 0 ? args[i + 1] : undefined;
};
const valued = new Set(["from", "size", "fps"]);
const target = args.find((a, i) => !a.startsWith("--") && !(i > 0 && valued.has(args[i - 1].slice(2))));
if (!target) {
  console.error("usage: node new-project.mjs <target-dir> [--from <kit-dir>] [--portrait | --size WxH] [--fps N]");
  process.exit(1);
}
const dest = path.resolve(target);
if (fs.existsSync(dest) && fs.readdirSync(dest).length) {
  console.error(`${dest} already exists and is not empty`);
  process.exit(1);
}
const from = opt("from") ? path.resolve(opt("from")) : path.join(here, "..", "template");
if (!fs.existsSync(path.join(from, "style.json")) || !fs.existsSync(path.join(from, "index.html"))) {
  console.error(`${from} is not a style kit (no style.json / index.html)`);
  process.exit(1);
}
// what belongs to one film (or to the reference), not to the style
const skip = new Set(["ref", "renders", "node_modules", ".hyperframes", "voice", "narration.wav", "timing.json", ".DS_Store", "REVIEW.md"]);
fs.cpSync(from, dest, { recursive: true, filter: (src) => !skip.has(path.basename(src)) });

const name = path.basename(dest);
for (const f of ["meta.json", "package.json"]) {
  const p = path.join(dest, f);
  if (!fs.existsSync(p)) continue;
  const j = JSON.parse(fs.readFileSync(p, "utf8"));
  if (f === "meta.json") j.id = j.name = name;
  else j.name = name;
  fs.writeFileSync(p, JSON.stringify(j, null, 2) + "\n");
}
const sp = path.join(dest, "style.json");
const style = JSON.parse(fs.readFileSync(sp, "utf8"));
const size = args.includes("--portrait") ? "1080x1920" : opt("size");
if (size) {
  const [w, h] = size.split("x").map(Number);
  style.canvas = { ...style.canvas, width: w, height: h };
}
if (opt("fps")) style.canvas = { ...style.canvas, fps: Number(opt("fps")) };
fs.writeFileSync(sp, JSON.stringify(style, null, 2) + "\n");

console.log(`created ${dest}${opt("from") ? ` in the style of ${from}` : " from the neutral starter"}
next: ${opt("from") ? "read STYLE.md, write script.json, one compositions/<scene>.html per scene" : "set style.json, restyle index.html and the starter scenes, write STYLE.md"}, then  node scripts/build.mjs`);
