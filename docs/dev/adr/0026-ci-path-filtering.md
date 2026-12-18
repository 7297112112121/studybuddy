---
title: ADR-0026：CI 按变更路径裁剪，流程控制件采用 dorny/paths-filter
description: paths-filter v4 job 裁剪
---

# ADR-0026：CI 按变更路径裁剪，流程控制件采用 dorny/paths-filter

## 状态

已接受（PR 侧裁剪改由 ADR-0048 三档清单判定；deploy 侧仍适用本 ADR）

## 日期

2026-11-19

## 背景

- 闭合 ADR-0018 裁剪挂账；docs-only 现全量重建。

## 决策

1. ci.yml / deploy.yml 引入 dorny/paths-filter v4 裁剪。
2. 兜底式：命中无影响清单才跳；未命中、`.github/**` 全跑。
3. ci.yml 按 docs/**、website/**、*.md 跳；deploy 按无差异跳。
4. 跳过留痕 summary，重放兜底。
5. 修订 ADR-0022：例外须显式评审，本次即该 action。

## 备选方案

### 原生 paths
- 优点：零依赖。
- 缺点：卡检查。
- 否决原因：粒度差。

### 拆分文件
- 优点：无第三方。
- 缺点：维护翻倍。
- 否决原因：不划算。

### 手写 diff
- 优点：透明。
- 缺点：自维护。
- 否决原因：负担重。

### 不引入
- 优点：零风险。
- 缺点：挂账未闭。
- 否决原因：收益明确。

### 仅 PR 层
- 优点：零漂移。
- 缺点：push 全量。
- 否决原因：兜底可控。

## 后果

### 正面
- docs PR 秒级，push 不重建。
- 留痕可审计，例外可复用。

### 负面
- 第三方供应链与 changes 入回顾。

### 风险
- skipped 计为通过需实测，否则回退。
- 漏部署以兜底与重放压制。
