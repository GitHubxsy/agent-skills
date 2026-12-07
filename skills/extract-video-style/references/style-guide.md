# 风格指南 `STYLE.md` 和 `style.json`

`STYLE.md` 给人和 AI 读（为什么、何时）；`style.json` 给脚本读（数值）。两者说的是同一套东西，数值以 `style.json` 为准。

## STYLE.md 的格式

```markdown
# <风格名>

来源：<参考片名 / 文件>，<时长>，<画幅> @ <帧率>。取样：<看了哪些段>。第二支参考：<有 / 无>。

## 感觉
一行：密度、温度、动的多少。（例：轻松的手绘课堂；浅底黑线，几乎不用颜色；动作短促、落定就停。）

## 规则
- 6–12 条，每条一行，带数字，句式"当 X 时做 Y"。后面括号里给时间码证据。
- 例：正文底色 #ecf2f6，文字和描边纯黑；强调色 #8b9bf6 一屏最多一处，只给"答案"。（0:42, 2:10）
- 例：元素在说到它的那个词上弹入，0.3 s，带一次过冲；落定后不再动。（0:12–0:16）

## 结构
| 段 | 时长 | 内容 | 锁定 / 插槽 |
开场、正文（每个画面多久、几种排法）、收尾。写明哪些每支片都一样（锁定），哪些要换（插槽：标题、期数、三条要点…）。

## 画面
配色表（变量名 = style.json 的 token、色值、用在哪）；字（字体及替代、各级字号占画面高度的比例、字重）；
图形语言（线宽、圆角、填充、质感）；人物；版式（占比、留白、常驻元素占的区域、常用排法）。

## 时间
节奏（停留、出现间隔）；入场出场（方向、距离、时长、缓动）；转场；画面与旁白的先后。

## 字幕
位置、字号、样式、每行字数。

## 声音
旁白（音色的选择、语速、句长）；音乐；音效；响度。每项标：测量 / 听过 / 未核实。

## 证据
`references/analyze.md` 末尾那张时间码表，开头、中段、结尾都要有。

## 不要做
参考片明确没有、而模型默认会加的东西（例：渐变背景、发光、平滑漂移、要点列表、超过两种强调色）。

## 设计决定和未核实
参考片没给答案、自己定的地方（并说明依据）；替代（字体、音色）；没核实的（多半是声音）；和参考片仍有的差别。
```

写的时候：

- **版式写占比和关系**，不写坐标。规则得套得进参考片从没出现过的画面。
- **时间和颜色写准确数字**；目测的标 `≈`。
- 不要把参考片的**内容**写成风格（它讲的主题、它的台词）。人物和图标属于风格：写清造型，并指向 `ref/` 里的截图。
- "不要做"和规则同样重要：风格一半是克制。

## style.json

`scripts/build.mjs` 每次运行都把它写进工程。只改这个文件，不要改 `index.html` 里 `/*TOKENS*/` 之间的内容。

```json
{
  "name": "风格名",
  "source": "参考片名或路径",
  "canvas": { "width": 1920, "height": 1080, "fps": 30 },
  "tokens": {
    "--ground": "#f3f1ec", "--surface": "#ffffff", "--ink": "#16181d", "--ink-soft": "#6b7078",
    "--line": "#16181d", "--accent": "#3b5bdb",
    "--font": "\"Noto Sans SC\", sans-serif", "--mono": "\"JetBrains Mono\", monospace",
    "--radius": "24px", "--stroke": "3px"
  },
  "captions": { "show": true, "top": 0.87, "size": 0.037, "weight": 500, "color": "var(--ink)", "plate": "transparent", "width": 0.86 },
  "voice": { "voice": "zh-CN-YunxiNeural", "rate": "+0%", "speed": 1, "lufs": -16, "peak": -1.5, "gap": 0.28 },
  "pacing": { "sceneLead": 0.6, "sceneTail": 0.5 },
  "music": { "intro": "assets/music/intro.mp3", "introVol": 0.6, "bed": "assets/music/bed.mp3", "bedVol": 0.35 },
  "sfx": { "transition": ["whoosh-short", "whoosh"], "transitionVol": 0.3, "lead": 0.18, "pop": "pop", "popVol": 0.4 }
}
```

| 字段 | 含义 |
| --- | --- |
| `canvas` | 画幅和帧率，跟参考片一致（竖屏 1080×1920）。build 会把它写进所有 `data-width` / `data-height` 和根节点的 `data-fps` |
| `tokens` | CSS 变量，写进 `:root`。名字按**角色**起（ground、ink、accent），不按参考片起；可以自由增减（第二个世界的底色 `--ground-2`、渐变 `--card-grad`…）。build 另外自动提供 `--w`、`--h` |
| `captions.show` | `false` = 不出字幕 |
| `captions.top` / `size` / `width` | 字幕顶边、字号、最大宽度，**占画面高（宽）的比例**。超宽自动换行 |
| `captions.color` / `plate` / `weight` | 字色、底板色（无底板写 `"transparent"`）、字重。描边字之类更特别的样式直接改 `compositions/captions.html` |
| `voice.voice` | Edge TTS 音色。中文男声 `zh-CN-YunxiNeural`、`zh-CN-YunjianNeural`，女声 `zh-CN-XiaoxiaoNeural`、`zh-CN-XiaoyiNeural`；英文 `en-US-GuyNeural`、`en-US-AriaNeural`。全部音色：`uv run --with edge-tts edge-tts --list-voices` |
| `voice.voice: null` | 无旁白模式：不合成配音，每行持续它的 `dur` 秒（默认 `pacing.lineDur`）。配合 `"captions": { "show": false }`、`pacing` 里的 `sceneLead` / `sceneTail` / `gap` 设 0 |
| `voice.rate` | 保持 `+0%`：按原速合成，最后统一变速，音质更好 |
| `voice.speed` | 统一倍速。先用 1 跑一次，按 `字数 ÷ 旁白秒数` 算出实际语速，再调到参考片的语速（云希原速约每秒 4 个汉字） |
| `voice.lufs` / `peak` / `gap` | 每段旁白的目标响度、峰值上限、段间停顿（秒） |
| `pacing` | 每个场景第一句之前、最后一句之后的留白（秒）。参考片切得紧就调小 |
| `music` | 文件存在才生效。`intro` 盖住第一个场景后停；`bed` 从第二个场景起垫到结尾（没有 intro 就从头垫）。`bedVol` 要让人声明显高于音乐，渲染后听或量 |
| `sfx.transition` | 每次换场景时轮流用的音效名（`assets/sfx/<名>.mp3`）。参考片转场没有音效：`[]` |
| `sfx.lead` | 转场音效比切点提前多少秒 |
| `sfx.pop` | 讲稿里 `"pop"` 落点用的音效名；`null` = 不用 |

`script.json` 顶层写同名字段（`voice`、`speed`、`gap`、`sceneLead`…）或 `music` / `sfx` 对象，可以只对某一支片覆盖风格的默认值。

## 风格落在工程的哪里

| 风格的哪部分 | 放在哪 | 谁继承 |
| --- | --- | --- |
| 颜色、字体、线宽、圆角、画幅、字幕、配音、音乐 | `style.json` | 全部 |
| 组件画法（卡片、标题、标签、线稿） | `index.html` 的共用样式 | 所有场景 |
| 动效（入场、强调、出场的时长 / 缓动 / 位移） | `index.html` 的 `window.fx` | 所有场景 |
| 开场、收尾 | `compositions/opener.html`、`closer.html`，文字来自 `script.json` 的 `meta` | 每支片原样用 |
| 常用画面类型 | 1–3 个示范场景 | 新场景从它们复制 |
| 字幕样式、进度条 | `compositions/captions.html`、`chapter-bar.html` | 每支片原样用 |
| 为什么、何时、不要做 | `STYLE.md` | 读的人 |

场景文件里不应出现写死的颜色、字体和动效时长——出现了，就把它提到 `style.json` 或 `fx` 里。
