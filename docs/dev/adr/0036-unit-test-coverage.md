---
title: ADR-0036：单元测试覆盖率采用 Vitest v8 provider
description: @vitest/coverage-v8 单测轨覆盖率
---

# ADR-0036：单元测试覆盖率采用 Vitest v8 provider

## 状态

已接受

## 日期

2026-11-28

## 背景

- TDD 复跑单测只有 pass/fail，无覆盖率产物。
- 接口测试轨与 E2E 不在范围。

## 决策

- 新增 `@vitest/coverage-v8`，与 vitest 钉同（5.1.0）。
- 分母 `src/**` 减白名单（migrations、shadcn ui、`*.d.ts`），仅单测轨。
- 本地：`npm run test:report` 出 text 摘要与 HTML；gitignored。
- CI：单测步骤带 `--coverage.reportOnFailure`，覆盖率四指标、用例结果与失败清单写进 job summary；不设门禁，渲染故障不反转结论。
- 指标仅在 Job Summary 呈现，不外发。

## 备选方案

### @vitest/coverage-istanbul
- 优点：源码插桩，指标细。
- 缺点：运行更慢、依赖更重。
- 否决原因：v8 原生采集零配置。

### 第三方覆盖率平台
- 优点：趋势面板。
- 否决原因：数据外发与顶层规则冲突。

### 仅统计被测文件
- 优点：零白名单维护。
- 否决原因：分母不含未触达文件。

## 后果

### 正面
- 复跑即得报告。

### 负面
- E2E 范围代码计入分母，数值偏低，不可与全栈混读。
- 白名单需随目录维护。

### 风险
- vitest 与 provider 强耦合，升级须同步。
