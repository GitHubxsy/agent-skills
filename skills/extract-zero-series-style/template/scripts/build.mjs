// Builds the narration from script.json and stamps its timing into the project.
//   node scripts/build.mjs          -> reuse cached voice takes, restamp timing
//   node scripts/build.mjs --voice  -> regenerate every voice take first
//
// Voice: Edge TTS (online), read at its own pace, levelled, then sped up once at the end
// (audio by atempo, every time by the same factor). Needs node, ffmpeg and uv.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const P = (...a) => path.join(root, ...a);
const script = JSON.parse(fs.readFileSync(P("script.json"), "utf8"));
const voiceDir = P("assets/voice");
fs.mkdirSync(voiceDir, { recursive: true });
const regen = process.argv.includes("--voice");
const r2 = (n) => Math.round(n * 100) / 100;
const ff = (args, opt) => execFileSync("ffmpeg", ["-hide_banner", "-nostats", ...args], { stdio: ["ignore", "pipe", "pipe"], ...opt });

const cfg = {
  voice: "zh-CN-YunxiNeural", rate: "+0%", speed: 1.15, lufs: -16, peak: -1.5,
  gap: 0.28, sceneLead: 0.6, sceneTail: 0.5, ...script,
};

// ---------------------------------------------------------------- 1. voice
// One take per beat: lines that belong together are read in one breath. A line with "beat": true
// starts a new take; so does the first line of every scene.
const norm = (x) => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const beats = [];
for (const sc of script.scenes)
  for (const ln of sc.lines) {
    if (ln.beat || !beats.length || beats.at(-1).scene !== sc.id) beats.push({ id: ln.id, scene: sc.id, lines: [] });
    beats.at(-1).lines.push(ln);
  }

// loudness of a take, read from ffmpeg's loudnorm report (printed on stderr)
const inputI = (file) => {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "loudnorm=print_format=json", "-f", "null", "-"], { encoding: "utf8" });
  const m = (r.stderr || "").match(/"input_i"\s*:\s*"(-?[\d.]+|-inf)"/);
  return m && m[1] !== "-inf" ? parseFloat(m[1]) : null;
};

for (const b of beats) {
  b.text = b.lines.map((l) => l.say || l.cap).join("");
  b.mp3 = path.join(voiceDir, `${b.id}.mp3`);
  b.json = path.join(voiceDir, `${b.id}.json`);
  b.wav = path.join(voiceDir, `${b.id}.wav`);
  const key = `${cfg.voice}|${cfg.rate}|${cfg.speed}|${cfg.lufs}|${b.text}`;
  const keyFile = path.join(voiceDir, `${b.id}.key`);
  const fresh = fs.existsSync(b.mp3) && fs.existsSync(b.json) && fs.existsSync(b.wav) && fs.existsSync(keyFile) && fs.readFileSync(keyFile, "utf8") === key;
  if (regen || !fresh) {
    execFileSync("uv", ["run", "--quiet", "--with", "edge-tts", "python", P("scripts/tts_edge.py"), cfg.voice, cfg.rate, b.mp3, b.json], { input: b.text });
    const words = JSON.parse(fs.readFileSync(b.json, "utf8"));
    const lastEnd = words.at(-1).t + words.at(-1).d + 0.12;
    const i = inputI(b.mp3);
    const gain = i === null ? 0 : cfg.lufs - i;
    const limit = Math.pow(10, (cfg.peak - 0.3) / 20).toFixed(4);
    ff(["-v", "error", "-y", "-i", b.mp3, "-t", String(lastEnd), "-af", `volume=${gain.toFixed(2)}dB,alimiter=limit=${limit}:level=0:latency=1,atempo=${cfg.speed}`, "-ar", "44100", "-ac", "1", b.wav]);
    fs.writeFileSync(keyFile, key);
    console.log(`voice ${b.id.padEnd(5)} ${i === null ? "   ?" : i.toFixed(1)} LUFS -> ${cfg.lufs} (${gain >= 0 ? "+" : ""}${gain.toFixed(1)} dB)`);
  }
  const words = JSON.parse(fs.readFileSync(b.json, "utf8"));
  b.dur = (words.at(-1).t + words.at(-1).d + 0.12) / cfg.speed;
  // where each line starts inside the take: walk the spoken words by character count
  let acc = 0;
  const wpos = words.map((w) => { const p = acc; acc += norm(w.text).length; return p; });
  const wTotal = acc || 1;
  const lTotal = b.lines.reduce((n, l) => n + norm(l.say || l.cap).length, 0) || 1;
  let lacc = 0;
  b.lines.forEach((l, i) => {
    const target = (lacc / lTotal) * wTotal;
    lacc += norm(l.say || l.cap).length;
    const endTarget = (lacc / lTotal) * wTotal;
    let j = wpos.findIndex((p, k) => p + norm(words[k].text).length > target + 0.5);
    if (j < 0) j = words.length - 1;
    let k = words.length - 1;
    while (k > j && wpos[k] >= endTarget - 0.5) k--;
    l.rs = (i === 0 ? 0 : words[j].t - 0.05) / cfg.speed;
    l.re = (words[k].t + words[k].d) / cfg.speed;
  });
}

// ---------------------------------------------------------------- 2. one clock
let t = 0;
const scenes = [];
const flat = [];
const clips = [];
for (const sc of script.scenes) {
  const start = t;
  t += sc.lead ?? cfg.sceneLead;
  const lines = {};
  for (const b of beats.filter((x) => x.scene === sc.id)) {
    clips.push({ file: b.wav, start: t });
    for (const ln of b.lines) {
      lines[ln.id] = { s: r2(t + ln.rs - start), e: r2(t + ln.re - start) };
      flat.push({ id: ln.id, scene: sc.id, cap: ln.cap, start: r2(t + ln.rs), end: r2(t + ln.re), pop: ln.pop, captions: sc.captions !== false });
    }
    t += b.dur + cfg.gap + (b.lines.at(-1).pad || 0);
  }
  t += (sc.tail ?? cfg.sceneTail) - cfg.gap;
  t = Math.ceil(t * 30) / 30;
  scenes.push({ id: sc.id, chapter: sc.chapter ?? null, start: r2(start), dur: r2(t - start), lines });
}
const total = r2(t);

// ---------------------------------------------------------------- 3. one narration file
const inputs = clips.flatMap((c) => ["-i", c.file]);
const filters = clips.map((c, i) => `[${i}]adelay=${Math.round(c.start * 1000)}:all=1[a${i}]`).join(";");
const mix = clips.map((_, i) => `[a${i}]`).join("") + `amix=inputs=${clips.length}:normalize=0,apad=whole_dur=${total}[out]`;
ff(["-v", "error", "-y", ...inputs, "-filter_complex", `${filters};${mix}`, "-map", "[out]", "-ar", "44100", "-ac", "1", P("assets/narration.wav")]);
fs.writeFileSync(P("assets/timing.json"), JSON.stringify({ total, scenes, captions: flat }, null, 2));

// ---------------------------------------------------------------- 4. stamp the project
const stamp = (file, name, body, html = true) => {
  const p = P(file);
  if (!fs.existsSync(p)) return false;
  const [open, close] = html ? [`<!--${name}-->`, `<!--/${name}-->`] : [`/*${name}*/`, `/*/${name}*/`];
  const src = fs.readFileSync(p, "utf8");
  const a = src.indexOf(open);
  const b = src.indexOf(close);
  if (a < 0 || b < 0) return false;
  fs.writeFileSync(p, src.slice(0, a + open.length) + body + src.slice(b));
  return true;
};

// scene hosts
for (const s of scenes) if (!fs.existsSync(P(`compositions/${s.id}.html`))) console.warn(`! compositions/${s.id}.html is missing (scene "${s.id}" in script.json)`);
stamp(
  "index.html",
  "HOSTS",
  scenes
    .map(
      (s, i) => `
      <div id="${s.id}" data-composition-id="${s.id}" data-composition-src="compositions/${s.id}.html"
        data-start="${s.start}" data-duration="${s.dur}" data-track-index="1" data-track-kind="graphics"
        data-width="1920" data-height="1080" style="z-index:${i + 1}"></div>`,
    )
    .join("") + "\n      ",
);
let idx = fs.readFileSync(P("index.html"), "utf8");
idx = idx.replace(/(data-duration=")[^"]*(" data-total-dur)/g, `$1${total}$2`);
fs.writeFileSync(P("index.html"), idx);

// music: the title music plays the title card and stops; the bed starts again under the voice
const mu = { intro: "assets/music/ref-intro.mp3", introVol: 0.6, bed: "assets/music/ref-bed.mp3", bedVol: 0.95, ...(script.music || {}) };
const len = (f) => parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", P(f)]).toString());
let music = "";
const body0 = scenes[1] ? scenes[1].start : total;
if (mu.intro && fs.existsSync(P(mu.intro)))
  music += `
      <audio id="music-intro" class="clip" src="${mu.intro}" data-start="0" data-duration="${r2(Math.min(len(mu.intro), body0 - 0.1))}"
        data-track-index="7" data-volume="${mu.introVol}" data-fade-out="0.3"></audio>`;
if (mu.bed && fs.existsSync(P(mu.bed))) {
  // the bed is looped with a one-second crossfade when the film is longer than the track
  const L = len(mu.bed);
  let at = r2(body0 + 0.3);
  for (let i = 0; at < total - 1; i++) {
    const d = r2(Math.min(L, total - at));
    const last = at + d >= total - 0.01;
    music += `
      <audio id="music-bed${i || ""}" class="clip" src="${mu.bed}" data-start="${at}" data-duration="${d}"
        data-track-index="${8 + (i % 2)}" data-volume="${mu.bedVol}" data-fade-in="${i ? 1 : 0.5}" data-fade-out="${last ? 2 : 1}"></audio>`;
    at = r2(at + L - 1);
  }
}
stamp("index.html", "MUSIC", music + "\n      ");

// sound effects: a whoosh on every scene change, a pop wherever a line says "pop": <0..1 through the line>
const sfx = [
  ...scenes.slice(1).map((s, i) => [i % 2 ? "whoosh" : "whoosh-short", s.start - 0.18, 0.3]),
  ...flat.filter((l) => typeof l.pop === "number").map((l) => ["pop", l.start + (l.end - l.start) * l.pop, 0.4]),
].filter(([n]) => fs.existsSync(P(`assets/sfx/${n}.mp3`)));
stamp(
  "index.html",
  "SFX",
  sfx
    .map(
      ([n, at, v], i) => `
      <audio id="sfx-${i}" class="clip" src="assets/sfx/${n}.mp3" data-start="${r2(Math.max(0, at))}" data-duration="${n === "pop" ? 0.72 : 0.57}"
        data-track-index="${5 + (i % 2)}" data-volume="${v}"></audio>`,
    )
    .join("") + "\n      ",
);

// each scene gets its own line times, relative to its start
for (const s of scenes) stamp(`compositions/${s.id}.html`, "T", JSON.stringify({ dur: s.dur, ...s.lines }), false);

// title card and sign-off text
const meta = { series: script.series || "从零开始理解 Agent", episode: script.episode || "第一期", subtitle: script.subtitle || "" };
stamp("compositions/title.html", "TITLE", JSON.stringify(meta), false);
stamp("compositions/outro.html", "ENDLINE", `「${meta.series}」${meta.episode} · 完`);

// captions (a scene with "captions": false carries its own words, e.g. the title card)
const caps = flat.filter((l) => l.captions);
const esc = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");
stamp("compositions/captions.html", "CAPS", caps.map((l) => `\n    <div class="cap" id="cap-${l.id}"><span>${esc(l.cap)}</span></div>`).join("") + "\n    ");
stamp("compositions/captions.html", "T", JSON.stringify(caps.map((l) => [l.id, l.start, l.end])), false);

// chapter bar
const body = scenes.filter((s) => s.chapter);
stamp("compositions/hud.html", "T", JSON.stringify({ start: body[0] ? body[0].start : 0, total, chapters: body.map((s) => ({ name: s.chapter, start: s.start, dur: s.dur })) }), false);

console.log(`total ${total}s`);
for (const s of scenes) console.log(s.id.padEnd(8), String(s.start).padStart(7), String(s.dur).padStart(6));
