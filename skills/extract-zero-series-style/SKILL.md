---
name: extract-zero-series-style
description: 制作「从零开始理解 X」风格的系列讲解视频——粉笔黑板片头 + 踩点小人舞蹈、浅蓝灰手绘线稿正文、底部字幕 + 章节进度条小人、黑板总结片尾，云希配音（Edge TTS）、片头音乐与底乐、转场音效全部自动生成。当用户要求"按从零开始理解 Agent 系列的风格做视频"、"做下一期"、"用同样的片头/配音/背景音乐做一个讲解视频"、"把这篇文章做成系列讲解视频"时使用。Use for narrated Chinese explainer episodes in the "从零开始理解" chalkboard series style, built with HyperFrames.
---

# 从零开始理解 X · 系列视频

把一篇文章（或一个主题）做成 2.5–3 分钟的旁白讲解视频，风格与「从零开始理解 Agent」七期完全一致。
这个 skill 自带可直接渲染的工程模板、配音与排时脚本、七期完整源码作范例。

渲染引擎是 HyperFrames。**不需要另外安装任何 skill**：做这个系列要用到的 HyperFrames 规则写在 `references/hyperframes.md`（动手写场景前先读它），完整的 HyperFrames 文档随本 skill 附带在 `vendor/` 里。HyperFrames 命令行由 `npx` 在第一次运行时自动下载。

## 需要的环境

- `node` 22 或更高、`ffmpeg`、`uv`（用来临时装 `edge-tts`）。
- 联网：Edge TTS 是在线服务（不需要任何 API Key）；第一次运行 `npx hyperframes` 要下载命令行。

开工前先确认这三个命令都在：`node --version && ffmpeg -version | head -1 && uv --version`。缺哪个就告诉使用者去装，不要绕过。

下文的 `npx hyperframes` 一律指 `npx --yes hyperframes@0.10.15`（和模板、附带文档同一版本）。

## 一期视频的结构（固定）

| 段落 | 内容 | 时长 |
| --- | --- | --- |
| 片头 `title` | 蓝黑粉笔黑板、系列名、（第 N 期）、打字副标题、粉笔小人踩着片头音乐跳舞 | 约 8 秒 |
| 正文 4–6 个场景 | 浅蓝灰底、黑描边卡片、一个强调色；每个场景对应进度条上的一章 | 每个 15–35 秒 |
| 片尾 `outro` | 黑板「总结一下」→ 三条要点 → 下期预告 → 结束语，吉祥物拿教鞭 | 约 25 秒 |

全程：底部字幕、章节进度条（小人沿着走）、旁白、底乐、转场 whoosh。

## 工作流程

### 1. 建工程

```bash
node <SKILL_DIR>/scripts/new-episode.mjs <目标目录> --series "从零开始理解 Agent" --episode "第八期" --subtitle "一句话副标题"
```

系列名可以换成任何「从零开始理解 X」。片头的字号和右下角括号会按系列名长度自动调整。

### 2. 写讲稿 `script.json`

**先写稿，再做画面**：旁白是整片的时钟。写法和字段见 `references/script.md`，要点：

- 写口语稿，不是文章原文：先给问题，再给术语；一句话说清谁在做什么。
- `cap` 是字幕（给眼睛），`say` 是读音（给耳朵）：数字、文件名、符号在 `say` 里写成读法（"四十二"、"count 点 t x t"、"M C P"）。
- 带 `"beat": true` 的行另起一段合成；同一个意思的几句放在一段里连着读。
- 每个场景一个 `id`（对应 `compositions/<id>.html`）和一个 `chapter`（进度条上的章节名，2–4 个字）。
- 全片 600–750 个汉字 ≈ 2.5–3 分钟。

### 3. 生成配音并排时

```bash
node scripts/build.mjs          # 只重新合成改过的段落
node scripts/build.mjs --voice  # 全部重新合成
```

它会：用 Edge TTS 原速合成每一段 → 每段调到 −16 LUFS → 统一 1.15 倍速 → 混成 `assets/narration.wav` →
把每句的起止时间写进每个场景文件（`T`）、字幕、进度条、场景排布、音乐和音效。**改了稿子就重跑一次，不要手改时间。**

### 4. 做场景

每个场景一个 `compositions/<id>.html`，从 `compositions/demo.html` 复制开始。规矩见 `references/style.md`：

- 每个元素在旁白**说到它的那个词**出现：`A("行id", 0.5)` 表示那句话说到一半的时刻。
- 内容放在 y 40–880 之间（字幕在 928，进度条在 1014）。
- 一个场景讲一件事，画面跟着一个具体例子走，不放要点列表。
- 需要现成画法（卡片、终端、文件、流程图、对比卡、吉祥物、大模型小人）时，去 `examples/ep01`–`ep07` 里找最接近的场景照着改。

### 5. 设计这一期的片头舞蹈

**每一期的片头动画都不一样**，而且和主题有关（第二期递纸条 = 记事本，第六期把方块压扁 = 压缩）。
在 `compositions/title.html` 里改姿势表 `P` 和节拍表 `moves`，做法和七个范例见 `references/title-dance.md`。

### 6. 改片尾

`compositions/outro.html` 里标了 `EDIT PER EPISODE` 的几行：这一期的问题、三条要点、补充一句、下期主题。
片尾固定用六句台词 `e1`–`e6`（见 `references/script.md`）。系列最后一期把「下期预告」换成回顾，参考 `examples/ep07/outro.html`。

### 7. 检查（必须做）

```bash
npx hyperframes check --json     # 必须 0 error
```

然后**按每句旁白结束的时刻抽帧，逐张看**，流程和常见问题清单在 `references/review.md`。
这一步在七期里每期都查出了 3–6 个问题（文字出框、标签互相压住、初始状态泄漏），不能跳过。

### 8. 渲染并交付

```bash
npx hyperframes render --output renders/<名字>.mp4
ffmpeg -i renders/<名字>.mp4 -af loudnorm=print_format=summary -vn -f null - 2>&1 | grep "Input"
```

整轨应在 −16 LUFS 左右。交付时如实说明：声音只测量过、没有人听过；哪些英文词的读法没确认。

## 换音乐（可选）

模板自带片头音乐和底乐，直接用即可。想换成别的曲子时，在 `script.json` 里设
`"music": { "intro": "assets/music/你的片头.mp3", "bed": "assets/music/你的底乐.mp3" }`；删掉这两个文件则无音乐渲染。
换了片头音乐后，`title.html` 里的 `beat` 数组要改成新曲子的拍点（`npx hyperframes beats <文件> --json`）。

## 参考文件

| 要做什么 | 读 |
| --- | --- |
| HyperFrames 的合成契约、命令、时间怎么来 | `references/hyperframes.md` |
| 写讲稿、`script.json` 的全部字段、片尾六句 | `references/script.md` |
| 配色、字号、版面分区、组件画法、动效规则、`fx` 助手 | `references/style.md` |
| 片头小人的骨架、姿势参数、道具、七期编舞 | `references/title-dance.md` |
| 抽帧检查流程、踩过的坑 | `references/review.md` |
| 七期完整源码（场景、片头、讲稿） | `examples/ep01` … `examples/ep07` |
| HyperFrames 完整文档（通用，按需查） | `vendor/README.md` 起 |
