---
title: ADR-0048：CI 三档变更门控与并行阶段流水线
description: 按变更规模分档裁剪测试层，阶段作业并行，变异测试迁出 PR 默认轨
---

# ADR-0048：CI 三档变更门控与并行阶段流水线

## 状态

已接受

## 日期

2026-12-19

## 背景

- PR 校验时长由变异测试与串行 verify 链主导：feat 约 500–670s，docs/skill 约 40–50s，小规模变更仍走全链。

## 决策

- 三档门控：file-only（无影响清单）、light（提示词、文案、样式、脚本、agent-service）、medium（业务代码，兜底）；清单真源 `.github/ci-tiers.json`，判定脚本 `scripts/ci/classify-changes.mjs` 在门闸与 Docker 作业经 GitHub API 判定（不 checkout），阶段作业 checkout 后经本地 git diff 判定。
- 必需检查名保持不变：`Lint & Type-check & Test & Build` 为门闸作业，轮询阶段作业结论并在门闸内完成单测 blob 合并、增量覆盖率阈值与摘要；`Docker build` 仅 medium 实际构建。
- 阶段作业并行：Static checks（格式/lint/type-check 与接口测试并行，docker run 懒启动 PG/Redis，仅 light/medium）、Unit tests 5 分片、E2E 6 分片（仅 medium，`E2E_SKIP_BUILD=1` 复用预构建产物、workers 4）；Discipline bindings 并入门闸。
- 变异测试迁出 PR 默认轨至 `mutation.yml`（夜间、手动、PR `run-mutation` 标签触发）；Stryker 增加 `concurrency: 4` 与 `--incremental` 缓存复用，阈值不变。
- 修订 ADR-0026（PR 侧裁剪改由 ci-tiers 判定，deploy 侧保留 paths-filter）与 ADR-0037（变异 job 位置与触发）。

## 备选方案

### 依赖图测试影响面裁剪

- 否决原因：维护成本与漏测风险，本期不采纳。

### 补充缓存（.next / Playwright 浏览器 / uv）

- 已评估 Playwright 浏览器与 uv venv 缓存：恢复耗时高于收益，回退不启用；`.next` 缓存暂缓。

## 后果

### 正面

- 实测时长：light 约 56s、medium 约 115s；file-only 必需检查作业 3–4s（整体运行时长受 GitHub Actions 调度固定延迟影响）。

### 负面

- light 档跳过 E2E 与镜像构建；变异质量门禁由 PR 期转为夜间/按需。
- 门闸作业依赖 Actions jobs API 轮询，需 `actions: read` 权限。

### 风险

- 分片数调整须同步门闸预期作业名；必需检查名与 ruleset 保持一致。