# 检查

`check` 只能查出坏掉的东西，查不出难看的，更查不出"不像"。每个风格包、每支片都做这一遍，再渲染。

## 流程

1. `npx hyperframes check --json`：**必须 0 error**。warning 逐条看：
   - `content_overlap` / `clipped_text` / `text_box_overflow`：几乎都是真问题，改版面。
   - `line_unread`：一句字停留太短。提前出现，或给那句旁白加 `pad`。
   - `first_frame_empty`：第 0 帧是空的。它是缩略图，让标题或主图从一开始就在。
   - `outside_safe_zone`（竖屏）：内容落在平台界面下面。字幕和关键内容挪进安全区。
   - `text_below_floor`：字小于 28 px。除非参考片的风格就是这样且你写进了 `STYLE.md`，否则放大。
2. **按每句旁白结束的时刻抽帧**（那一刻这句话该出现的东西都已出现）：

   ```bash
   TS=$(python3 -c "
   import json;d=json.load(open('assets/timing.json'))
   print(','.join(str(round(c['end']+0.15,2)) for c in d['captions']))")
   npx hyperframes snapshot --at 0.1,$TS
   ```

   它输出拼图（contact sheet），**每一张都打开看**。
3. 对每一帧问：
   - 有没有文字出框、被压住、两块字叠在一起？
   - 这一刻画面上有没有东西？（一句话说了 4 秒而画面只有标题 = 要提前放点东西）
   - 有没有不该出现的东西提前出现？（初始状态泄漏）
   - 字幕有没有压到内容？
4. **对风格**（做风格包时和参考片的帧并排；做新片时对 `STYLE.md` 逐条）：
   - 颜色是不是只用了 `style.json` 里的；强调色的用量是否符合规则；
   - 字号层级、线宽、圆角是否一致；
   - 版式占比、留白是否像；常驻元素的位置对不对；
   - "不要做"里的东西有没有混进来。
5. **对动效**：静帧看不出动效。对渲染好的样片抽密帧，和参考片同类动作的密帧并排：

   ```bash
   node <SKILL_DIR>/scripts/ref.mjs sheet renders/sample.mp4 12.2 1 mine.jpg --fps 12
   ```

6. 改完只对改过的时刻再抽一次帧确认。
7. 渲染后量响度：`ffmpeg -i renders/x.mp4 -af loudnorm=print_format=summary -vn -f null - 2>&1 | grep Input`（旁白目标见 `style.json`）。
8. 在工程里写 `REVIEW.md`：查出并改掉了什么、保留了哪些警告及原因、没检查什么（声音没人听过、哪些读法没确认）、最弱的镜头、和风格指南的偏离。交付时照实说。

## 常见问题

| 现象 | 原因 | 改法 |
| --- | --- | --- |
| 元素从场景一开始就显示 | `fromTo` 的起始状态可见，被立即渲染 | 加 `immediateRender: false`，或开头 `gsap.set(…, { opacity: 0 })` |
| `check` 报 `visible_markup_comment` | 文字里有 `/*`，如 `rules/*.md` | 把 `*` 写成 `&#42;` |
| 逐个出现的元素顺序乱了 | 用了 `:nth-of-type` / `:nth-child` | 给每个元素写 id |
| 一排标签超出卡片 | 中文 + 等宽混排比估算的宽 | 缩短文字；别指望 `overflow: hidden` |
| 零尺寸容器里的东西缩放时乱飞 | 缩放原点在容器左上角 | 对里面的图形做缩放 |
| 有意的遮盖被判重叠 | — | 给上层元素加 `data-layout-allow-overlap data-layout-allow-occlusion` |
| 场景前几秒是空的 | 第一句只对应一个标题 | 让主体外壳在第一句中段就进来，内容随后再填 |
| 改了 `index.html` 的 `:root`，下次构建又变回去 | 那一段由 `style.json` 生成 | 改 `style.json` 的 `tokens` |
| 换了画幅后版面错位 | 场景里写死了 1920×1080 的坐标 | 用百分比、弹性布局、`var(--w)` / `var(--h)` |
| 配音某个词读得怪 | 合成器按自己的规则读 | 在 `say` 里拆开写（"M C P"、"sub agent"） |
| 底乐里有人声或别的声音 | 从参考片切的片段没分离干净，或带了原片音效 | 换一段区间重切 |
| 画面和声音对不上 | 手改了时间，或改稿后没重跑 | 只改 `script.json`，然后 `node scripts/build.mjs` |
| `check` 报 `contrast_aa_failure` | 照搬了参考片的浅色底配白字 | 把那个颜色加深到对比度 ≥ 3:1，并在 `STYLE.md` 的"设计决定"里记一笔 |
| 做出来"不像" | 颜色对了，但线宽、字重、留白、动效时长是默认值 | 回到 A5，按顺序逐项和参考帧比 |
