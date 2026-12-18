---
title: ADR-0037：变异测试采用 StrykerJS
description: @stryker-mutator/vitest-runner 变异测试；CI 独立 job；零外发
---

# ADR-0037：变异测试采用 StrykerJS

## 状态

已接受（变异 job 位置与触发改由 ADR-0048 修订：迁至 mutation.yml）

## 日期

2026-11-28

## 背景

- 覆盖率证明「代码被执行」不证明「断言有裁判力」，断言强度需变异测试独立度量。

## 决策

- 新增 `@stryker-mutator/core` + `@stryker-mutator/vitest-runner`，两包版本互钉。
- `stryker.config.json`：testRunner vitest；coverageAnalysis `perTest`；门禁经 thresholds.break 承载。
- 报告：clear-text 摘要 + json 进 job summary，数据不外发；HTML 仅本地临时，gitignored 不归档。
- 本地入口 `npm run test:mutation`；CI 独立 job，不与单测 job 合并。

## 备选方案

### 自研变异引擎
- 优点：零新依赖。
- 否决原因：AST 变异算子与增量调度工程量远超需求。

### 非 TS 生态变异工具
- 否决原因：与 vitest/TS 工具链不通。

## 后果

### 正面
- 恒真断言、缺失断言在杀死率上显形。

### 负面
- 变异运行慢，需独立 CI job。
- Stryker 与 vitest 版本强耦合，升级需核对兼容矩阵。
- Windows 沙箱复制失败经 ignorePatterns 收窄规避。

### 风险
- 模块级静态变异体成本占比过高时，运行时长可能再度成为负担。
