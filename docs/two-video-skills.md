# 两个做视频的 Skill：一个固化风格，一个抽取风格

我用 AI 编程助手做了七期讲解视频[「从零开始理解 Agent」](https://github.com/GitHubxsy/nanoAgent/tree/book/videos/hyperframes-agent/exports)，过程中沉淀出两个 Skill，都在 [agent-skills](https://github.com/GitHubxsy/agent-skills/tree/main/skills) 仓库里。两者都用 [HyperFrames](https://github.com/heygen-com/hyperframes)（把 HTML 渲染成视频）出片，文档随 Skill 附带。

## extract-zero-series-style：照一个系列，做一个系列

**来源。** 不少人私信问我：「从零开始理解大模型」系列的视频是怎么做的？

那个系列由昇腾文档体验团队制作，风格很好认：粉笔黑板片头、踩着音乐跳舞的小人、浅底黑线稿的正文、底部的章节进度条。我之前试过用 GPT 模型复刻这种风格，效果一直没有达到预期。最近重新用上 Claude 模型，做出了七期「从零开始理解 Agent」，效果达到了我的基本要求。

于是我把整个做法抽取成了 Skill，大家可以用它做出相同风格的视频。如果用了 Skill 效果还是不行，那多半说明：用什么模型，关系很大。

**对比。** 左边是参考片，右边是用 Skill 做的。

![片头对比](images/two-video-skills/zero-title.jpg)

![正文对比](images/two-video-skills/zero-body.jpg)

**用法。** [Skill 在这里](https://github.com/GitHubxsy/agent-skills/tree/main/skills/extract-zero-series-style)。一条命令建新一期，换个系列名就能做「从零开始理解 X」。改了讲稿重跑脚本，配音、字幕、进度条自动重排。七期源码都在里面，可以照着改。

## extract-video-style：给一支参考片，抽出它的风格

**来源。** 第一个 Skill 只会一种风格。但做它的过程是通用的：看参考片，量出配色、字号、节奏，再重建。第二个 Skill 把这个过程本身做成了流程，换一支参考片不用从头摸索。

**两步。**

1. **抽取**：测量参考片（切点、调色板、响度、语速、动效时长），写成带时间码证据的风格指南，并做成一个可渲染的"风格包"。
2. **制作**：从风格包建新工程，换内容，出片。

**对比。** 测试用的是 X 上[一支 29 秒的竖屏视频](https://x.com/67bruh67/status/2128790162385895889)（@67bruh67）：玻璃卡片弧形轮播，没有旁白，每张卡停 4 拍。左边是参考片，右边是抽出风格后做的 Agent 七期卡片。

![卡片对比](images/two-video-skills/glass-card.jpg)

![收尾对比](images/two-video-skills/glass-end.jpg)

这支片子没有旁白，为此 Skill 补了按音乐拍点排画面的模式。[Skill 在这里](https://github.com/GitHubxsy/agent-skills/tree/main/skills/extract-video-style)，这个风格包的源码在它的 [`examples/glass-carousel`](https://github.com/GitHubxsy/agent-skills/tree/main/skills/extract-video-style/examples/glass-carousel) 里。

## 怎么选

| 你的情况 | 用哪个 |
| --- | --- |
| 就要粉笔黑板 + 线稿课堂这个风格 | `extract-zero-series-style` |
| 看中了别的视频的风格 | `extract-video-style` |

## 用之前要知道的

- 需要 Node.js 22+、FFmpeg、uv 和联网。
- AI 听不到声音，音乐和读音要人听一遍。
- 抽取做不到一模一样：上图里卡片插图就比原片粗糙，差别会写进风格指南。
- `extract-video-style` 目前只完整跑过这一支新参考片。
