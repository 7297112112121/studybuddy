---
title: ADR-0032：AI 长期记忆采用 Mem0（pgvector 后端）落自有 PostgreSQL
description: mem0 落自有 PostgreSQL
---

# ADR-0032：AI 长期记忆采用 Mem0（pgvector 后端）落自有 PostgreSQL

## 状态

已接受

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
## 备选方案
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
