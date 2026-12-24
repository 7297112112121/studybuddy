---
title: ADR-0039：聊天消息 markdown 渲染采用 react-markdown
description: assistant 气泡渲染唯一经 react-markdown，裸 HTML 转义，GFM 经 remark-gfm
---

# ADR-0039：聊天消息 markdown 渲染采用 react-markdown

## 状态

已接受（2026-12-21 合并 ADR-0049：聊天消息 markdown 渲染启用 remark-gfm）

## 日期

2026-12-02（2026-12-20 启用 GFM；2026-12-21 合并 ADR-0049）

## 背景

- assistant 回复含 markdown 语法，纯文本不可读；user 语法符号应原样可见。
- 尚无渲染依赖；回复为回合制流式，非逐 token 高频渲染。
- AXY-54 用户故事（已批准）要求助手气泡按可读排版呈现表格、代码块、删除线、待办清单与自动链接；仅按 CommonMark 渲染时表格露出原始竖线文本。
- 现有直接依赖 `react-markdown@10.1.0`；`pnpm-lock.yaml` 中 website 侧已存在 `remark-gfm@4.0.1`。

## 决策

1. markdown 一律经 react-markdown 渲染，不手写正则替换；
2. 不启用 `rehype-raw`，裸 HTML 默认转义，AI 输出 HTML 不进 DOM；
3. 样式经 `components` 映射手写 Tailwind 类，不引入 @tailwindcss/typography；
4. 仅 assistant 气泡渲染，user 气泡保持纯文本；
5. 启用 GFM：新增直接依赖 `remark-gfm`（官方 unified/remark 生态 GFM 插件，MIT，4.x minor 随 lockfile 锁定），与 `react-markdown@10.1.0` 配套；`ChatMarkdown` 经 `remarkPlugins={[remarkGfm]}` 启用 GFM，解析表格、删除线、待办清单与自动链接；新增元素样式仍经 `components` 映射手写 Tailwind（原「GFM 暂缓」条款经 ADR-0049 修订）。

## 备选方案

### streamdown
- 优点：AI 流式场景增量解析有优化。
- 缺点：生态新、定制窄。
- 否决原因：整段重解析无性能瓶颈，优先生态成熟度。

### markdown-to-jsx
- 优点：单包轻量。
- 缺点：无 remark 插件面。
- 否决原因：插件生态是长期主诉求。

### 自研 remark 插件仅解析表格
- 缺点：需自维护 GFM 表格语法与边界，且删除线/待办/自动链接仍需重复实现。
- 否决原因：违背本 ADR「不手写」边界，维护成本高。

### 手写正则替换
- 否决原因：本 ADR 第 1 条已否决；安全边界不可控。

### 更换渲染库
- 否决原因：本 ADR 备选方案已评审否决，不重开。

## 后果

### 正面
- markdown 可读，HTML 默认不进 DOM。
- 标准插件覆盖 AXY-54 AC-1/AC-4；GFM 语法随上游维护。

### 负面
- `components` 映射的 Tailwind 类需手工维护。
- 新增一个直接依赖，需随 `react-markdown` 主版本升级核对兼容。

### 风险
- 自动链接将 URL 转为外链：沿用 react-markdown 默认 URL 安全过滤与既有 `a` 外链属性（`target="_blank"`、`rel="noreferrer"`）。
- GFM 附带脚注等语法不在 AXY-54 AC 范围，不单独承诺样式。