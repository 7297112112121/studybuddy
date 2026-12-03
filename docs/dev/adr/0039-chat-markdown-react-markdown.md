---
title: ADR-0039：聊天消息 markdown 渲染采用 react-markdown
description: assistant 气泡 markdown 渲染唯一经 react-markdown；裸 HTML 默认转义；user 气泡保持纯文本
---

# ADR-0039：聊天消息 markdown 渲染采用 react-markdown

## 状态

已接受（Accepted）

## 日期

2026-12-02

## 背景

- AI 试点轨聊天消息列上线：assistant 回复含标题、列表、粗体、代码块等 markdown 语法，纯文本渲染不可读；user 输入为短文本，语法符号应原样可见。
- 项目尚无 markdown 渲染依赖；聊天回复为回合制流式（逐 chunk 更新），非逐 token 高频渲染。

## 决策

assistant 气泡 markdown 渲染采用 react-markdown：

1. 渲染唯一：markdown → React 元素一律经 react-markdown，不引入第二渲染库，不手写正则替换；
2. 安全默认：不启用 `rehype-raw`，裸 HTML 默认转义，AI 输出中的 HTML 不进入 DOM；
3. 样式经 `components` 映射手写 Tailwind 类，不引入 @tailwindcss/typography；
4. 渲染范围仅 assistant 气泡，user 气泡保持纯文本；
5. GFM 扩展（表格/删除线/任务列表）不随本决策引入，需要时再评审 `remark-gfm`。

## 备选方案

### streamdown

- 优点：Vercel 面向 AI 流式聊天定制，未闭合块的增量解析有优化。
- 缺点：生态新、定制面窄；回合制流式场景收益有限。
- 否决原因：当前场景整段重解析无性能瓶颈，优先生态成熟度。

### markdown-to-jsx

- 优点：单包轻量。
- 缺点：无 remark 插件面，后续扩展（GFM、数学公式）受限。
- 否决原因：插件生态是长期扩展的主诉求。
