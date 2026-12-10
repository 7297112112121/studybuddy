---
title: ADR-0018：CI/CD 流水线采用 GitHub Actions
description: PR 校验、master 自动部署开发测试、tag v* 人工放行部署生产
---

# ADR-0018：CI/CD 流水线采用 GitHub Actions

## 状态

已接受

## 日期

2026-11-12

## 背景

- 公共仓库：Actions 免费，required reviewers 可用。
- 两台服务器跑 Compose，要求三环境。

## 决策

CI/CD 采用 GitHub Actions：

- PR → lint / typecheck / Vitest / 构建 / E2E（临时 Compose）；零机密。
- push master → 构建 → 门禁 → 推仓库（短 SHA）→ 自动部署开发测试。
- push tag v* → production 环境 required reviewers 放行（禁自批）→ 部署生产。
- 4核4G 独占生产；2核4G 跑开发测试。
- 原生 ssh 拉镜像、迁移库、滚动更新；回滚 = 重放历史 tag。
- 不自建 runner；不上 GitOps；不追新。

## 备选方案

### GitLab CI
- 优点：功能当量。
- 缺点：双仓库。
- 否决原因：与仓库原生一体。

### appleboy/ssh-action
- 优点：社区最大 SSH action。
- 缺点：个人维护，供应链面。
- 否决原因：原生 ssh 零供应链。

## 后果

### 正面
- 零持续成本；晋升全可追溯。

### 负面
- 开发 / 测试共驻 2核4G；runner 排队不可控。

### 风险
- Actions 故障即部署中断；runbook 保留手工部署。
