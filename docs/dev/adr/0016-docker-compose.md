---
title: ADR-0016：部署编排采用 Docker Compose
description: 单机 compose 编排五服务
---

# ADR-0016：部署编排采用 Docker Compose

## 状态

已接受

## 日期

2026-11-12

## 背景

- 服务清单：app、PostgreSQL 17 + pgvector、Redis、SeaweedFS 加反向代理共五个。
- 数据自持排除托管平台；编排成本与规模成比例。

## 决策

部署编排采用 Docker Compose（v5.7.1），单机自托管：

- `compose.yaml` 编排五服务，内部只绑内网，公网入口是反向代理。
- Next.js `standalone` 最小镜像，运行时注入环境变量。
- 数据服务定义 healthcheck，app 按 service_healthy 依赖。
- 数据目录挂 host 卷，镜像钉版本禁 `latest`。
- `.env` 不进仓库；升级 = pull && up -d，回滚 = 改回上一 tag。

## 备选方案

### k3s
- 优点：单机完整 K8s。
- 缺点：控制面负担不成比例。
- 否决原因：大炮打蚊子。

### Docker Swarm
- 优点：内置 Docker。
- 缺点：classic Swarm 已废弃。
- 否决原因：功能重叠。

### Nomad
- 优点：单二进制运维简洁。
- 缺点：BSL 许可证非 OSI。
- 否决原因：无调度需求。

## 后果

### 正面
- compose 文件即部署单元与拓扑文档。

### 负面
- 单机即单点；升级秒级停机。

### 风险
- pg_dump + 卷快照是上线硬性前置项；配置变更纳入 code review。
