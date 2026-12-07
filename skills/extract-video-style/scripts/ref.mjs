#!/usr/bin/env node
// Measure a reference video. Needs node 18+, ffmpeg and ffprobe.
//
//   node ref.mjs probe <video> <outdir> [--transcribe] [--lang zh]
//       analysis.json + overview / opening / ending / cut contact sheets
//   node ref.mjs sheet <video> <start> <seconds> <out.jpg> [--fps 8] [--cols 4]
//       a dense contact sheet of one moment (a transition, an entrance)
//   node ref.mjs frame <video> <t> <out.png> [--grid]
//       one full-size frame; --grid draws a line every 10% of width and height (50% is thicker)
//   node ref.mjs crop <video> <t> <x,y,w,h> <out.png>
//       a region of one frame, enlarged 3x
//   node ref.mjs pick <video> <t> <x,y> [<x,y> ...]
//       exact colours at pixel positions
//   node ref.mjs music <video> <outdir> [--intro 0-7.7] [--bed 30-185] [--no-vocals]
//       cut the title music and a background bed out of the reference
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [cmd, ...rest] = process.argv.slice(2);
const flags = {};
const pos = [];
for (let i = 0; i < rest.length; i++) {
  const a = rest[i];
  if (a.startsWith("--")) {
    const next = rest[i + 1];
    if (next !== undefined && !next.startsWith("--")) (flags[a.slice(2)] = next), i++;
    else flags[a.slice(2)] = true;
  } else pos.push(a);
}
const die = (m) => (console.error(m), process.exit(1));
const r2 = (n) => Math.round(n * 100) / 100;
const run = (bin, args, opt = {}) => spawnSync(bin, args, { encoding: "utf8", maxBuffer: 1 << 28, ...opt });
const ff = (args) => {
  const r = run("ffmpeg", ["-hide_banner", "-nostats", "-v", "error", "-y", ...args]);
  if (r.status !== 0) die(`ffmpeg failed: ${r.stderr}`);
};
const hex = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

function info(video) {
  if (!video || !fs.existsSync(video)) die(`no such file: ${video}`);
  const j = JSON.parse(run("ffprobe", ["-v", "error", "-show_format", "-show_streams", "-of", "json", video]).stdout);
  const v = j.streams.find((s) => s.codec_type === "video");
  if (!v) die("no video stream");
  const [n, d] = (v.avg_frame_rate || "0/1").split("/").map(Number);
  return {
    duration: r2(parseFloat(j.format.duration)),
    width: v.width,
    height: v.height,
    aspect: r2(v.width / v.height),
    fps: d ? r2(n / d) : null,
    audioStreams: j.streams.filter((s) => s.codec_type === "audio").length,
    subtitleStreams: j.streams.filter((s) => s.codec_type === "subtitle").length,
  };
}

// one small raw frame -> colour clusters with their share of the frame
function colours(video, t, w = 96) {
  const meta = info.cache;
  const h = Math.max(2, Math.round((w * meta.height) / meta.width / 2) * 2);
  const r = spawnSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", video, "-frames:v", "1", "-vf", `scale=${w}:${h}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 26 });
  const buf = r.stdout;
  const bins = new Map();
  for (let i = 0; i + 2 < buf.length; i += 3) {
    const k = ((buf[i] >> 3) << 10) | ((buf[i + 1] >> 3) << 5) | (buf[i + 2] >> 3);
    const b = bins.get(k) || [0, 0, 0, 0];
    b[0]++, (b[1] += buf[i]), (b[2] += buf[i + 1]), (b[3] += buf[i + 2]);
    bins.set(k, b);
  }
  return { n: buf.length / 3, bins: [...bins.values()].map(([c, r, g, b]) => ({ c, r: r / c, g: g / c, b: b / c })) };
}
// merge near-identical bins (anti-aliasing, compression noise) into named colours
function cluster(bins, total, keep = 10, near = 26) {
  const out = [];
  for (const b of bins.sort((a, z) => z.c - a.c)) {
    const hit = out.find((o) => Math.hypot(o.r - b.r, o.g - b.g, o.b - b.b) < near);
    if (hit) hit.c += b.c;
    else out.push({ ...b });
  }
  return out
    .sort((a, z) => z.c - a.c)
    .slice(0, keep)
    .map((o) => ({ hex: hex(o.r, o.g, o.b), share: r2(o.c / total) }))
    .filter((o) => o.share >= 0.003);
}

function sheet(video, start, dur, out, fps = 8, cols = 4) {
  const n = Math.max(1, Math.round(dur * fps));
  const rows = Math.ceil(n / cols);
  ff(["-ss", String(Math.max(0, start)), "-i", video, "-t", String(dur), "-vf", `fps=${fps},scale=${Math.round(1920 / cols)}:-2,tile=${cols}x${rows}:padding=4:color=white`, "-frames:v", "1", "-q:v", "3", out]);
}

function probe() {
  const [video, out] = pos;
  if (!out) die("usage: ref.mjs probe <video> <outdir> [--transcribe] [--lang zh]");
  const meta = (info.cache = info(video));
  fs.mkdirSync(out, { recursive: true });
  const D = meta.duration;

  // contact sheets: the whole film, the opening, the ending
  const N = 48;
  ff(["-i", video, "-vf", `fps=${N}/${D},scale=320:-2,tile=8x6:padding=4:color=white`, "-frames:v", "1", "-q:v", "3", path.join(out, "overview.jpg")]);
  const open = Math.min(12, D);
  sheet(video, 0, open, path.join(out, "opening.jpg"), 4, 8);
  sheet(video, Math.max(0, D - 12), Math.min(12, D), path.join(out, "ending.jpg"), 2, 6);

  // hard cuts (frame-to-frame difference); sequential reveals on one layout score lower than a cut
  const sc = run("ffmpeg", ["-hide_banner", "-nostats", "-i", video, "-an", "-vf", "scale=320:-2,select='gt(scene,0.12)',metadata=print:file=-", "-f", "null", "-"]);
  const changes = [];
  let pt = null;
  for (const line of sc.stdout.split("\n")) {
    const a = line.match(/pts_time:([\d.]+)/);
    if (a) pt = parseFloat(a[1]);
    const b = line.match(/scene_score=([\d.]+)/);
    if (b && pt !== null) changes.push({ t: r2(pt), score: r2(parseFloat(b[1])) });
  }
  // a dissolve scores on several frames in a row: keep the strongest of each run
  const merged = [];
  for (const c of changes) {
    const last = merged.at(-1);
    if (last && c.t - last.t < 0.5) {
      if (c.score > last.score) Object.assign(last, c, { frames: last.frames + 1 });
      else last.frames++;
    } else merged.push({ ...c, frames: 1 });
  }
  const cuts = merged.filter((c) => c.score >= 0.3);
  const holds = cuts.map((c, i) => r2((cuts[i + 1]?.t ?? D) - c.t)).concat(cuts[0] ? [cuts[0].t] : [D]).sort((a, b) => a - b);
  const stat = (a) => (a.length ? { count: a.length, min: a[0], median: a[Math.floor(a.length / 2)], max: a.at(-1) } : null);
  // close-ups of a few cuts spread over the film
  const pickN = Math.min(6, cuts.length);
  const shown = [];
  for (let i = 0; i < pickN; i++) {
    const c = cuts[Math.floor(((i + 0.5) * cuts.length) / pickN)];
    const f = `cut-${String(c.t.toFixed(1)).replace(".", "_")}.jpg`;
    sheet(video, c.t - 0.75, 1.5, path.join(out, f), 8, 4);
    shown.push(f);
  }

  // colour: per sampled frame the ground (largest colour), then the palette of each third
  const samples = [];
  const S = 36;
  for (let i = 0; i < S; i++) {
    const t = r2(((i + 0.5) * D) / S);
    const c = colours(video, t);
    const top = cluster(c.bins.map((b) => ({ ...b })), c.n, 4);
    samples.push({ t, ground: top[0]?.hex, top, raw: c });
  }
  const pal = (list) => {
    const all = list.flatMap((s) => s.raw.bins.map((b) => ({ ...b })));
    return cluster(all, list.reduce((n, s) => n + s.raw.n, 0), 12);
  };
  // grounds that hold for a stretch = the film's "worlds" (e.g. a dark title card, a light body)
  const worlds = [];
  for (const s of samples) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(s.ground.slice(i, i + 2), 16));
    const w = worlds.find((x) => Math.hypot(x.rgb[0] - r, x.rgb[1] - g, x.rgb[2] - b) < 40);
    if (w) w.times.push(s.t);
    else worlds.push({ ground: s.ground, rgb: [r, g, b], times: [s.t] });
  }

  // sound
  let audio = null;
  if (meta.audioStreams) {
    const ln = run("ffmpeg", ["-hide_banner", "-nostats", "-i", video, "-vn", "-af", "loudnorm=print_format=json", "-f", "null", "-"]).stderr;
    const g = (k) => parseFloat((ln.match(new RegExp(`"${k}"\\s*:\\s*"(-?[\\d.]+)"`)) || [])[1]);
    const sd = run("ffmpeg", ["-hide_banner", "-nostats", "-i", video, "-vn", "-af", "silencedetect=noise=-40dB:d=0.35", "-f", "null", "-"]).stderr;
    const gaps = [];
    let s0 = null;
    for (const line of sd.split("\n")) {
      const a = line.match(/silence_start: ([\d.]+)/);
      if (a) s0 = parseFloat(a[1]);
      const b = line.match(/silence_end: ([\d.]+)/);
      if (b && s0 !== null) gaps.push({ start: r2(s0), end: r2(parseFloat(b[1])) }), (s0 = null);
    }
    audio = {
      integratedLUFS: g("input_i"),
      truePeakdBTP: g("input_tp"),
      loudnessRange: g("input_lra"),
      silences: gaps,
      note: "Silences below -40 dB for 0.35 s or more. Few or none usually means music runs under the voice. Loudness is of the whole mix; nothing here identifies voice, music style or beat sync: listen, or run `hyperframes beats` on a music-only stretch.",
    };
  }

  // narration: optional transcript -> pace and caption-sized phrases
  let narration = null;
  if (flags.transcribe && meta.audioStreams) {
    const wav = path.join(out, "audio.wav");
    ff(["-i", video, "-vn", "-ar", "16000", "-ac", "1", wav]);
    const lang = flags.lang || "zh";
    const tr = run("npx", ["--yes", "hyperframes@0.10.15", "transcribe", wav, "--model", lang === "en" ? "small.en" : "small", "--language", lang, "--json", "-d", out], { timeout: 1800000 });
    const phrases = [];
    for (const line of ((tr.stdout || "") + "\n" + (tr.stderr || "")).split("\n")) {
      try {
        const j = JSON.parse(line);
        if (j.type === "words" && j.words?.length) phrases.push({ start: j.words[0].start, end: j.words.at(-1).end, text: j.words.map((w) => w.text).join(/[a-z]/i.test(j.words[0].text) ? " " : "") });
      } catch {}
    }
    if (phrases.length) {
      const cjk = lang === "zh" || lang === "ja";
      const units = (x) => (cjk ? [...x.replace(/[^\p{L}\p{N}]/gu, "")].length : x.split(/\s+/).filter(Boolean).length);
      const spoken = phrases.reduce((n, p) => n + (p.end - p.start), 0);
      const lens = phrases.map((p) => units(p.text)).sort((a, b) => a - b);
      narration = {
        language: lang,
        firstWordAt: phrases[0].start,
        lastWordEnds: phrases.at(-1).end,
        unit: cjk ? "characters" : "words",
        pacePerSecond: r2(phrases.reduce((n, p) => n + units(p.text), 0) / spoken),
        phraseLength: { median: lens[Math.floor(lens.length / 2)], max: lens.at(-1) },
        note: "Machine transcript (whisper small): wording and proper nouns can be wrong; times are phrase-level and the pace includes the pauses inside phrases. Music before the first word is often swallowed into the first phrase: confirm firstWordAt by ear or against audio.silences.",
        phrases,
      };
    } else narration = { error: "transcription produced nothing", detail: (tr.stderr || "").slice(-400) };
  }

  const third = (a, b) => samples.filter((s) => s.t >= a && s.t < b);
  // the first and last seconds get their own, denser samples: a title card is short
  const dense = (from, to) => Array.from({ length: 6 }, (_, i) => ({ raw: colours(video, r2(from + ((i + 0.5) * (to - from)) / 6)) }));
  const head = Math.min(8, D / 4);
  const analysis = {
    source: path.resolve(video),
    ...meta,
    orientation: meta.width >= meta.height ? "landscape" : "portrait",
    cuts: {
      note: "score 0..1 = how much the frame changed. >= 0.3 is listed as a cut; softer changes (reveals, moves) are in `softChanges`. A dissolve lasts several `frames`.",
      hard: cuts,
      holdSeconds: stat(holds),
      softChanges: merged.filter((c) => c.score < 0.3).length,
      sheets: shown,
    },
    colour: {
      note: "share = part of the sampled pixels. Compressed video shifts colours by a few units: confirm the ones you keep with `ref.mjs pick`.",
      worlds: worlds.map((w) => ({ ground: w.ground, share: r2(w.times.length / S), from: w.times[0], to: w.times.at(-1), samples: w.times.length })).sort((a, b) => b.share - a.share),
      firstSeconds: { range: [0, r2(head)], palette: pal(dense(0, head)) },
      body: { range: [r2(head), r2(D - head)], palette: pal(third(head, D - head)) },
      lastSeconds: { range: [r2(D - head), D], palette: pal(dense(D - head, D)) },
      samples: samples.map(({ t, ground, top }) => ({ t, ground, top })),
    },
    audio,
    narration,
    sheets: { overview: "overview.jpg (48 frames, left to right, top to bottom)", opening: `opening.jpg (first ${open}s at 4 fps)`, ending: "ending.jpg (last 12s at 2 fps)" },
  };
  fs.writeFileSync(path.join(out, "analysis.json"), JSON.stringify(analysis, null, 2));
  fs.writeFileSync(path.join(out, ".gitignore"), "*\n");

  console.log(`${meta.width}x${meta.height} ${meta.fps} fps, ${D}s, ${meta.audioStreams} audio stream(s)`);
  console.log(`cuts: ${cuts.length} hard${analysis.cuts.holdSeconds ? `, hold median ${analysis.cuts.holdSeconds.median}s (min ${analysis.cuts.holdSeconds.min}, max ${analysis.cuts.holdSeconds.max})` : ""}, ${analysis.cuts.softChanges} softer changes`);
  console.log("worlds: " + analysis.colour.worlds.map((w) => `${w.ground} ${Math.round(w.share * 100)}% (${w.from}-${w.to}s)`).join("  "));
  console.log("body palette: " + analysis.colour.body.palette.slice(0, 8).map((c) => `${c.hex} ${Math.round(c.share * 100)}%`).join("  "));
  if (audio) console.log(`audio: ${audio.integratedLUFS} LUFS, peak ${audio.truePeakdBTP} dBTP, ${audio.silences.length} silences`);
  if (narration?.pacePerSecond) console.log(`narration: ${narration.pacePerSecond} ${narration.unit}/s, first word at ${narration.firstWordAt}s, phrase median ${narration.phraseLength.median}`);
  console.log(`wrote ${path.join(out, "analysis.json")} and ${3 + shown.length} contact sheets. Look at every sheet.`);
}

function music() {
  const [video, out] = pos;
  if (!out) die("usage: ref.mjs music <video> <outdir> [--intro a-b] [--bed a-b] [--no-vocals]");
  info(video);
  fs.mkdirSync(out, { recursive: true });
  const range = (x) => {
    const [a, b] = String(x).split("-").map(Number);
    if (!(b > a)) die(`bad range "${x}", expected start-end in seconds`);
    return [a, b];
  };
  if (flags.intro) {
    const [a, b] = range(flags.intro);
    ff(["-ss", String(a), "-i", video, "-t", String(b - a), "-vn", "-af", `afade=t=out:st=${Math.max(0, b - a - 0.3)}:d=0.3`, "-ar", "44100", "-b:a", "192k", path.join(out, "intro.mp3")]);
    console.log(`wrote ${path.join(out, "intro.mp3")} (${r2(b - a)}s)`);
  }
  if (flags.bed) {
    const [a, b] = range(flags.bed);
    let src = video;
    let ss = ["-ss", String(a), "-t", String(b - a)];
    if (flags["no-vocals"]) {
      // remove the narration by source separation (downloads a model on first use)
      const tmp = path.join(out, ".sep");
      fs.mkdirSync(tmp, { recursive: true });
      const part = path.join(tmp, "bed.wav");
      ff(["-ss", String(a), "-i", video, "-t", String(b - a), "-vn", "-ar", "44100", "-ac", "2", part]);
      const r = spawnSync("uv", ["run", "--quiet", "--python", "3.11", "--with", "demucs", "--with", "torchaudio<2.9", "--with", "soundfile", "python", "-m", "demucs", "--two-stems", "vocals", "-o", tmp, part], { stdio: "inherit" });
      src = path.join(tmp, "htdemucs", "bed", "no_vocals.wav");
      if (r.status !== 0 || !fs.existsSync(src)) die("source separation failed; rerun without --no-vocals on a stretch that has no narration");
      ss = [];
    }
    const o = path.join(out, "bed.mp3");
    ff([...ss.slice(0, 2), "-i", src, ...ss.slice(2), "-vn", "-ar", "44100", "-b:a", "192k", o]);
    fs.rmSync(path.join(out, ".sep"), { recursive: true, force: true });
    console.log(`wrote ${o} (${r2(b - a)}s${flags["no-vocals"] ? ", narration removed" : ""}). Listen for leftover voice or sound effects before using it.`);
  }
  if (!flags.intro && !flags.bed) die("nothing to do: pass --intro a-b and/or --bed a-b");
}

if (cmd === "probe") probe();
else if (cmd === "sheet") {
  const [video, start, dur, out] = pos;
  if (!out) die("usage: ref.mjs sheet <video> <start> <seconds> <out.jpg> [--fps 8] [--cols 4]");
  info(video);
  sheet(video, parseFloat(start), parseFloat(dur), out, parseFloat(flags.fps || 8), parseInt(flags.cols || 4));
  console.log(`wrote ${out}: ${Math.round(dur * (flags.fps || 8))} frames, ${r2(1 / (flags.fps || 8))}s apart, left to right`);
} else if (cmd === "frame") {
  const [video, t, out] = pos;
  if (!out) die("usage: ref.mjs frame <video> <t> <out.png> [--grid]");
  const m = info(video);
  const vf = flags.grid
    ? ["-vf", `drawgrid=w=iw/10:h=ih/10:t=2:c=red@0.7,drawgrid=w=iw/2:h=ih/2:t=5:c=yellow@0.9`]
    : [];
  ff(["-ss", t, "-i", video, "-frames:v", "1", ...vf, out]);
  console.log(`wrote ${out} (${m.width}x${m.height}${flags.grid ? `; red lines every ${m.width / 10}px across and ${m.height / 10}px down, yellow at the centre` : ""})`);
} else if (cmd === "crop") {
  const [video, t, box, out] = pos;
  if (!out) die("usage: ref.mjs crop <video> <t> <x,y,w,h> <out.png>");
  info(video);
  const [x, y, w, h] = box.split(",").map(Number);
  ff(["-ss", t, "-i", video, "-frames:v", "1", "-vf", `crop=${w}:${h}:${x}:${y},scale=iw*3:ih*3:flags=neighbor`, out]);
  console.log(`wrote ${out} (3x)`);
} else if (cmd === "pick") {
  const [video, t, ...pts] = pos;
  if (!pts.length) die("usage: ref.mjs pick <video> <t> <x,y> [<x,y> ...]");
  info(video);
  for (const p of pts) {
    const [x, y] = p.split(",").map(Number);
    // average a 3x3 patch: single pixels carry compression noise
    const r = spawnSync("ffmpeg", ["-v", "error", "-ss", t, "-i", video, "-frames:v", "1", "-vf", `crop=3:3:${Math.max(0, x - 1)}:${Math.max(0, y - 1)}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
    const b = r.stdout;
    const avg = [0, 1, 2].map((k) => { let s = 0; for (let i = k; i < b.length; i += 3) s += b[i]; return s / (b.length / 3); });
    console.log(`${p}  ${hex(...avg)}`);
  }
} else if (cmd === "music") music();
else die("commands: probe | sheet | frame | crop | pick | music   (see the header of this file)");
