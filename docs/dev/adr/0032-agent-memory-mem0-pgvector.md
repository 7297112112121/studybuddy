---
title: ADR-0032：AI 长期记忆采用 Mem0（pgvector 后端）落自有 PostgreSQL
description: mem0 落自有 PostgreSQL
---

# ADR-0032：AI 长期记忆采用 Mem0（pgvector 后端）落自有 PostgreSQL

## 状态

已接受（2026-12-20 条款修订：AXY-57）

## 日期

2026-11-23

## 背景

- 硬约束：多副本一致、SQL 可查、无独立备份面。
- 框架为 AgentScope 2.0.12。

## 决策

1. Mem0Middleware 承载 mem0 OSS（extra_agent_middlewares）；
2. vector/history 经 Next 内网 API 落 pgvector，llm 绑 DeepSeek，embedder 绑智谱 Embedding-3；
3. 不用 AgenticMemory/ReMe 与独立向量库；
4. 凭据经环境变量注入；
5. 表结构归属由特性裁定；
6. 钉 mem0 minor，不足另立 ADR。

## 修订（2026-12-20，AXY-57）

- 第 2 条修订：取消经 Next 内网 API 存取；记忆由 agent-service 直连同实例新建独立库 `studybuddy_memory`（启用 pgvector，共用 `studybuddy` 账号），独立于 Next 业务库与 AgentScope 框架库；history 用 agent-service 本地 SQLite，接受单副本约束（多副本前另议）。
- 依赖钉版：`mem0ai>=2.2.1,<2.3`、`psycopg[binary,pool]>=3.3.10,<3.4`；强制关闭 mem0 遥测（`MEM0_TELEMETRY=false`，禁止未经开发者同意对外上报）。
- 记忆表结构归属记忆域（agent-service）：mem0 自建集合表与 `agent_memory_last_seen`。
### ReMe + pgvector 透传
- 优点：同样落库。
- 缺点：第三方透传，有 open 缺陷。
- 否决原因：一等程度低。
### AgenticMemoryMiddleware
- 优点：一等内建，零新增依赖。
- 缺点：文件态。
- 否决原因：与硬约束全部冲突。
### 自建记忆中间件
- 优点：读写受控。
- 缺点：全链路自建。
- 否决原因：违背「开箱即用」。
## 后果
### 正面
- 落库，备份随库覆盖。
- 计算零自建。
### 负面
- 新增 mem0 依赖与智谱密钥。
- 适配层是自维护代码。
### 风险
- mem0 迭代快，钉 minor。
- 万条级检索性能未验证。
