---
title: ADR-0041：agent-service 事件总线采用 RedisMessageBus
description: python 侧事件总线由 InMemory 换装框架自带 RedisMessageBus,新增 redis 依赖;自研总线否决
---

# ADR-0041：agent-service 事件总线采用 RedisMessageBus

## 状态

已接受(Accepted)

## 日期

2026-12-11

## 背景

- AXY-30 管家主动开口依赖跨会话投递(inbox+wake);InMemoryMessageBus 为单进程试点态,重启即失,前置架构裁决 5 明令「禁止试点态进生产」。
- AgentScope 2.0.12 自带 `RedisMessageBus`(Stream 队列原子 drain/回放日志/Pub-Sub wake),`create_app(message_bus)` 为必填参数,框架文档推荐形态即 `storage + RedisMessageBus`。
- Redis 为既有基础设施(ADR-0007,compose.dev.yaml 已含 Redis 7);python 侧缺 `redis` 客户端依赖,agentscope 以 extra `storage-redis` 提供。

## 决策

1. 总线唯一:python 侧事件总线一律 `RedisMessageBus`,不引入第二总线实现;
2. 依赖经 `agentscope[storage-redis]` 引入 `redis` 包,版本随 uv.lock;
3. 连接统一 `REDIS_URL` 环境变量(与 Next 侧 ADR-0007 同源变量,URL 形拆解为总线构造参数);
4. 持久化边界不变(ADR-0034):总线只承载传输态,业务持久化仍归 Next。

## 备选方案

### 继续用 InMemoryMessageBus
- 优点:零依赖、零配置。
- 缺点:重启丢投递,单进程天花板,违反裁决 5 的生产前置条件。
- 否决原因:主动开口的触发可靠性是产品核心语义,不可建立在易失传输上。

### 自研总线
- 否决原因:框架自带实现与框架 inbox/wake 语义原子对齐,自研需重新对齐协议,收益不成立。

## 后果

### 正面
- 投递不因服务重启丢失;多进程水平扩展留有通路;wake 经 Pub/Sub 低延迟。

### 负面
- python 侧新增 `redis` 依赖;Redis 成为投递链可用性依赖(既有基础设施单点,监控面已有连接异常留痕)。

### 风险
- 框架 wake 为 Pub/Sub best-effort(订阅前发布的唤醒丢失):缓解策略(inbox 持久+补投)由 AXY-30 编排承载(TR-01/C-04),总线层不重复兜底。
