---
title: ADR-0021：安全扫描采用 Trivy 镜像门禁 + Dependabot 依赖监听
description: Trivy 镜像门禁阻断 HIGH/CRITICAL；Dependabot 管依赖告警
---

# ADR-0021：安全扫描采用 Trivy 镜像门禁 + Dependabot 依赖监听

## 状态

已接受

## 日期

2026-11-12

## 背景

- 流水线需镜像门禁与依赖告警；TCR 个人版无内置扫描须自建；工具链免费。

## 决策

采用 Trivy 镜像门禁 + Dependabot 依赖监听，零成本。

- trivy-action（Trivy 锁 0.76.2）：`--exit-code 1` 阻断 HIGH/CRITICAL，构建后推前，豁免进 `.trivyignore`。
- 每周 scheduled Trivy fs 扫存量与 Compose。
- 部署镜像由 Dependabot docker 生态监听，seaweedfs 重点。

## 备选方案

### Grype
- 优点：开源。
- 缺点：扫描面窄。
- 否决原因：Trivy 扫描面更广。

### osv-scanner
- 优点：OSV 源纯净。
- 缺点：镜像扫描非强项。
- 否决原因：需原生扫描器。

### TCR 内置扫描
- 优点：企业版内置。
- 缺点：需企业版。
- 否决原因：不为扫描买企业版。

## 后果

### 正面
- 零成本，高危镜像到不了服务器。
- Trivy 管构建与存量，Dependabot 管部署镜像。

### 负面
- `.trivyignore`、Dependabot 配置与锁版本是新维护面，随季度回顾升级。

### 风险
- 供应链风险：action 一律钉完整 commit SHA。
