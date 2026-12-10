---
title: ADR-0025：客户端数据层采用 Route Handler + Server Actions
description: Server Actions + Route Handler
---

# ADR-0025：客户端数据层采用 Route Handler + Server Actions

## 状态

已取代

## 日期

2026-11-23

## 背景

- 个位数端点：轮询、乐观更新、突变。
- Server Actions 串行分发均 POST，无 GET 缓存。

## 决策

1. 服务端组件直读服务层。
2. 突变走 Server Actions：zod 校验，`useOptimistic`，`revalidatePath`。
3. 查询、轮询、流式对话走 Route Handler；类型 `import type` 复用。
4. Server Action 返回判别联合 `{ ok: true, data } | { ok: false, error }`。
5. 不引入客户端缓存库。

## 备选方案

### TanStack Query
- 优点：编排全。
- 缺点：冗余缓存层。
- 否决原因：原生已承载。

### SWR
- 优点：体积小。
- 缺点：编排弱。
- 否决原因：同上。

### 全走 Server Actions
- 优点：类型推断。
- 缺点：串行分发时延累加。
- 否决原因：归 Handler。

## 后果

### 正面
- 零新增依赖。
- 类型链贯通客户端。

### 负面
- 错误协议自维护。
- Route Handler 手写，类型漂移。
- 轮询与乐观更新自行实现。

### 风险
- 端点扩大时重复请求放大，以新 ADR 评估。
- 乐观更新时延超预期则改 Handler。
