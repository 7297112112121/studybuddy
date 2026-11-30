---
title: ADR-0038：agent-service HTTP 发起库采用 httpx
description: python 侧发起 HTTP 唯一经 httpx，统一接口消费零镜像；标准库 urllib 否决
---

# ADR-0038：agent-service HTTP 发起库采用 httpx

## 状态

已接受（Accepted）

## 日期

2026-11-30

## 背景

- 读写分流主裁决落定服务端查询工具接真实统一接口：查询/只读工具经内网 API 走 Next，`adapters/` 内网 client 需要异步 HTTP 发起能力；agent-service 现有依赖（fastapi/pydantic/uvicorn/agentscope）不含 HTTP 发起端。
- 调用面为 AgentScope 工具的 async 函数链，发起库须原生 async。

## 决策

python 侧发起 HTTP 采用 httpx：

1. 发起唯一：python 侧 HTTP 请求一律经 `httpx.AsyncClient`，不引入第二发起库；
2. 版本随 uv.lock，不手工钉版（与 fastapi 等既有依赖口径一致）；
3. 统一接口消费零镜像：响应 `{ok}` 判别联合按 JSON 解析直取载荷，不建 pydantic 业务数据模型（与 ADR-0034「python 无持久层、对业务数据零镜像」同源纪律，pydantic 仅限 AI 协议面）；
4. 会话凭据由调用方注入（Cookie 头透传，会话令牌透传裁决），client 不自持身份。

## 备选方案

### 标准库 urllib

- 优点：零依赖。
- 缺点：同步 API，async 链路需 `asyncio.to_thread` 包装；超时、连接复用、重定向均需手搓。
- 否决原因：维护成本高于一个成熟异步 client，且零依赖收益在已有 fastapi 生态的项目里不成立。
