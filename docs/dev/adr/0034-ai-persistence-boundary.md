---
title: ADR-0034：AI 服务持久化边界收敛——python 服务无持久层
description: python 服务不持持久化连接，AI 数据经 Next 内网 API 落库
---

# ADR-0034：AI 服务持久化边界收敛——python 服务无持久层

## 状态

已接受（2026-12-20 条款修订：AXY-57）

## 日期

2026-11-24

## 背景

- python 以 AgentScope 2.0 承载 Agent 能力，Next 承载 SSE 加工，同 compose 编排。
- 原方案 mem0 向量与 history 由 python 直连库，持久化分裂两个服务。
- 单一流约束延伸至 AI 链路：Next 定位 BFF，python 为计算引擎。

## 决策

1. python 不直连 PostgreSQL/Redis，不持数据库连接；
2. AI 数据（会话/消息/记忆/RAG 语料）一律经 Next 内网 API 落业务逻辑层入库；
3. 记忆与 RAG 数据经同一通道读写与适配；
4. 记忆表结构归属待特性裁定；
5. 凭据经环境变量注入。

## 修订（2026-12-20，AXY-57）

- 第 1、2 条例外：长期记忆数据（向量/记忆记录/最近对话时间）允许 agent-service 直连同实例独立记忆库 `studybuddy_memory`，不经 Next 内网 API、不落 Next 业务库与 AgentScope 框架库；其余 AI 数据仍守原边界。
- 记忆开关读取仍经 Next 内网只读端点（服务令牌守卫）。
### 维持 python 直连数据库
- 优点：mem0 官方 pgvector 后端可用。
- 缺点：持久化路径分裂，写入无收拢点。
- 否决原因：与单一流约束冲突。
### python 自持文件态存储
- 优点：无跨服务往返。
- 缺点：多副本不一致、不可 SQL 查询。
- 否决原因：与记忆方案硬约束冲突。
## 后果
### 正面
- 持久化单一归口，审计与迁移单点收拢。
- python 无状态化，扩缩容无数据面。
### 负面
- 需实现内网 API 存储适配层。
- 每次记忆读写多一跳内网 HTTP。
### 风险
- 适配层对 mem0 检索算子覆盖面待核对。
