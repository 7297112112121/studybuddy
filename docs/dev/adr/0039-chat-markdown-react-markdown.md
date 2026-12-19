---
title: ADR-0039：聊天消息 markdown 渲染采用 react-markdown
description: assistant 气泡渲染唯一经 react-markdown，裸 HTML 转义
---

# ADR-0039：聊天消息 markdown 渲染采用 react-markdown

## 状态

已接受（第 5 条由 ADR-0049 修订）

## 日期

2026-12-02

## 背景

- assistant 回复含 markdown 语法，纯文本不可读；user 语法符号应原样可见。
- 尚无渲染依赖；回复为回合制流式，非逐 token 高频渲染。

## 决策

1. markdown 一律经 react-markdown 渲染，不手写正则替换；
2. 不启用 `rehype-raw`，裸 HTML 默认转义，AI 输出 HTML 不进 DOM；
3. 样式经 `components` 映射手写 Tailwind 类，不引入 @tailwindcss/typography；
4. 仅 assistant 气泡渲染，user 气泡保持纯文本；
5. GFM 不随本决策引入，需要时评审 `remark-gfm`（2026-12-20 经 ADR-0049 修订为启用 `remark-gfm`）。

## 备选方案

### streamdown
- 优点：AI 流式场景增量解析有优化。
- 缺点：生态新、定制窄。
- 否决原因：整段重解析无性能瓶颈，优先生态成熟度。

### markdown-to-jsx
- 优点：单包轻量。
- 缺点：无 remark 插件面。
- 否决原因：插件生态是长期主诉求。

## 后果

### 正面
- markdown 可读，HTML 默认不进 DOM。

### 负面
- `components` 映射的 Tailwind 类需手工维护。

### 风险
- GFM 未引入，输出含表格等语法时不渲染。
