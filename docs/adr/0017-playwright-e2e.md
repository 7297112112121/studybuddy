---
title: ADR-0017：E2E 测试采用 Playwright
description: Playwright 1.65 覆盖关键旅程，闭合 ADR-0012 盲区
---

# ADR-0017：E2E 测试采用 Playwright

## 状态

已接受

## 日期

2026-11-12

## 背景

- ADR-0012 盲区：异步 RSC 与端到端链路；Next.js 16 建议用 E2E 覆盖。
- 旅程横跨登录会话、资料直传、AI 流式输出；项目启用 `cacheComponents`。

## 决策

E2E 采用 Playwright：`@playwright/test`（v1.65）：

- `webServer` 自动拉起应用并探活，对生产构建跑测试。
- MVP 默认 Chromium；worker 并行，无需编排。
- `@next/playwright`（与 next 同版本）断言即时导航。
- 只覆盖关键旅程；LLM 调用一律 mock；独立测试库每轮重置。
- 纯函数与客户端组件归 Vitest；异步 RSC 由本层补齐。

## 备选方案

### Cypress
- 优点：开发体验出色。
- 缺点：并行编排是商业云功能。
- 否决原因：CI 并行要绑商业云。

### Selenium
- 优点：跨语言事实标准。
- 缺点：无 auto-wait、trace 等新特性。
- 否决原因：新一代工具全面占优。

## 后果

### 正面
- 官方背书闭合盲区；OSV 通告 0 条；trace 可回放。

### 负面
- 浏览器二进制大需 CI 缓存；flaky 用角色选择器压制。

### 风险
- `@next/playwright` 系 Experimental 锁同版本；测试依赖由 ADR-0018 拉起。
