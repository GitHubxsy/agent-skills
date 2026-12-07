# HyperFrames：需要知道的部分

HyperFrames 把 HTML 渲染成视频：它把一条暂停的时间线逐帧定位、截图、编码，所以每次渲染结果相同。
这里只写这个 skill 用得到的规则。完整文档随 skill 附带，在 `vendor/` 里（见文末）。

## 命令

CLI 不用安装，第一次运行时由 `npx` 下载（需要 Node.js 22+ 和 FFmpeg）。**固定用 0.10.15**，和模板、附带文档一致：

```bash
HF="npx --yes hyperframes@0.10.15"
$HF check --json                         # 语法、运行时、版面、动效、对比度检查；必须 0 error
$HF snapshot --at 1.3,12,30              # 在这些秒数截图，并拼成 contact sheet
$HF snapshot --review                    # 每个场景的开头和中间 + 每个转场前后
$HF preview --background                 # 后台起预览（Studio），给人看和手动调整
$HF preview --stop
$HF render --output renders/ep.mp4       # 渲染 MP4（画幅和帧率来自 style.json）
$HF beats <音频> --json                  # 取音乐拍点（换片头音乐时用）
$HF transcribe <wav> --model small --language zh --json   # 转写，核对配音读音
```

在工程目录里运行。`check` 的 JSON 很长，只看 `severity` 为 `error` 和 `warning` 的条目即可。

## 工程结构

```
style.json                 风格的数值：画幅、CSS 变量、字幕、配音、音乐、音效
script.json                讲稿
index.html                 根合成：共用样式和 fx 助手、场景宿主、字幕、音频
compositions/<场景>.html    每个场景一个文件
assets/                    字体、音乐、音效、配音（build.mjs 生成）
scripts/build.mjs          配音 + 排时 + 把 style.json 和时间写入各文件
```

`index.html` 里的场景宿主、叠加层、音频标签和 `:root` 变量由 `build.mjs` 生成，不要手写。

## 合成契约（违反了就渲染不对）

1. **场景文件**：全部内容包在 `<template>` 里；根元素写成
   `<div id="root" data-composition-id="<场景id>" data-width="1920" data-height="1080">`（宽高由 build 按 `style.json` 改写），样式里用 `#root { position: absolute; inset: 0; }`。
2. **三个名字必须相同**：文件名、`data-composition-id`、时间线键 `window.__timelines["<场景id>"]`。不一致时该场景会卡 45 秒然后显示静帧。
3. **每个场景一条暂停的时间线**：`const tl = gsap.timeline({ paused: true });`，所有补间加完后再注册。不要 `tl.play()`，不要把场景时间线加进根时间线。
4. **只用 `fromTo`（或 `set` / `to`），不用 `from`**：场景会被反复定位，`from` 的起点只记录一次，回退时会漂。
5. **一切可见状态都是时间线时间的函数**：不用 `Date.now()`、未设种子的 `Math.random()`、`setTimeout`、网络请求、`repeat: -1`。需要循环就按场景时长算出有限次数。
6. **id 全页唯一**：所有场景会装进同一个页面，所以 id 和类名都加场景名前缀。场景的脚本够不到别的文件里的元素。
7. **GSAP 要动的元素不要再写 CSS `transform`**；动 `x / y / scale / rotation / opacity`，不动 `left / top / width / height`。
8. **字体**：只有少数内置字体能直接按名字用（Inter、JetBrains Mono 等）。中文字体必须用 `@font-face` 指向工程里的文件——模板已在 `index.html` 里配好 Noto Sans SC（可变字重 100–900）。换字体：把开源字体文件放进 `assets/fonts/`，加一条 `@font-face`，再改 `style.json` 的 `--font`。不要用参考片里抠出来的字体文件。
9. **资源路径**写 `assets/...`（不带开头的 `/`），场景文件里也一样。
10. **音频**：每个 `<audio>` 要有 `id`、`class="clip"`、`data-start`、`data-duration`；同一轨道（`data-track-index`）上的片段时间不能重叠。音频全部由 `build.mjs` 写入。
11. **正文里出现 `/*`**（比如路径 `rules/*.md`）会被 lint 当成漏出来的注释：把 `*` 写成 `&#42;`。
12. **有意的遮挡 / 重叠**用最小范围的豁免：`data-layout-allow-overlap`、`data-layout-allow-occlusion`、`data-layout-allow-overflow`。

## 画幅

画幅不是固定的 1920×1080：以 `style.json` 的 `canvas` 为准，CSS 里用 `var(--w)`、`var(--h)`。场景里的位置尽量写百分比或弹性布局，
竖屏和横屏的字号都按短边 1080 来定（可读文字不小于 28 px）。竖屏发布到短视频平台时，`check` 会提示平台界面遮挡的安全区（顶部、底部、右侧），关键内容和字幕要避开。

## 时间怎么来

不手写时间。`build.mjs` 把每句旁白相对于场景开头的起止时间写进场景文件：

```js
const T = /*T*/{"dur":14,"d1":{"s":0.6,"e":3},"d2":{"s":3.4,"e":7}}/*/T*/;
const A = (id, k = 0) => T[id].s + (T[id].e - T[id].s) * k;   // 这句话说到 k（0–1）的时刻
tl.fromTo("#demo-card", { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.45, ease: "expo.out" }, A("d2", 0.3));
```

一个场景显示的时间段是 `[start, start + dur)`：落在最后一帧之后的状态不会被渲染，所以清场动作放在 `T.dur - 0.25`。

## 给人预览

`npx --yes hyperframes@0.10.15 preview --background` 会起一个本地预览（Studio），人可以在里面拖时间线、改文字。
看完用 `preview --stop` 关掉。渲染前起一次预览、把链接给使用者，是 HyperFrames 推荐的交付方式。

## 想查更细的

| 问题 | 看 |
| --- | --- |
| 契约全文、工作流程 | `vendor/hyperframes/SKILL.vendored.md` |
| `data-*` 属性、变量、字体、常见 lint 错误 | `vendor/hyperframes/references/format.md` |
| 缓动、标题入场、转场的测量值 | `vendor/hyperframes/references/motion.md` |
| 检查与评审的完整方法 | `vendor/hyperframes/references/review.md` |
| 字幕、声音 | `vendor/hyperframes/references/captions.md`、`sound.md` |
| CLI 每个命令的细节、渲染失败怎么恢复 | `vendor/hyperframes-cli/SKILL.vendored.md` 及其 `references/` |
| 合成结构的细则 | `vendor/hyperframes-core/SKILL.vendored.md` 及其 `references/` |

`vendor/` 里的文档是通用的 HyperFrames 说明：其中"先写三条故事线让人挑""找音乐库""登录 HeyGen"等步骤**不适用于这里**——
风格来自参考片，配音和排时由 `build.mjs` 完成，按本 skill 的流程走即可。
