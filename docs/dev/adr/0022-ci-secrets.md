---
title: ADR-0022：CI 机密管理采用分环境隔离与三层分界
description: 应用机密零过 CI；action 钉完整 SHA
---

# ADR-0022：CI 机密管理采用分环境隔离与三层分界

## 状态

已接受

## 日期

2026-11-12

## 背景

- 公共仓库 PR 校验跑不可信代码，机密须不可见；应用机密只存服务器 `.env`。

## 决策

分环境隔离 + 三层分界：应用运行时机密零过 CI。

1. CI 只持 TCR 凭证与各服务器 SSH key，按 environment 分环境存放，production 加 required reviewers。
2. 应用运行时机密只存服务器 `.env`，CI 不持有。
3. `GITHUB_TOKEN` 最小权限；action 钉完整 commit SHA，白名单限官方组织，例外须 ADR 评审（现例外 dorny/paths-filter）。

## 备选方案

### 仓库级 secrets（不分环境）
- 优点：配置最简。
- 缺点：共用密钥，无审批门禁。
- 否决原因：Environments 免费。

### 腾讯云 SSM
- 优点：托管、集中轮换。
- 缺点：CI 仍需凭证访问。
- 否决原因：解决不存在的问题。

### HashiCorp Vault
- 优点：轮换成熟。
- 缺点：许可证 + 运维面。
- 否决原因：双杀。

## 后果

### 正面
- 爆炸半径收敛为两个可轮换凭证。
- 低环境凭证与生产密钥分离。

### 负面
- 多环境 secret 各自维护，不可回读，错配只能删除重建。

### 风险
- PR 校验不引用 secret，接触面为零。
- TCR 凭证与 SSH key 无自动轮换，季度轮换入回顾清单。
