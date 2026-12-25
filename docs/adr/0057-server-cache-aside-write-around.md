---
title: ADR-0057：服务端缓存采用 Cache-Aside + Write-Around
description: apps/web 服务层读路径 Cache-Aside、写路径 Write-Around，失效为 TTL 兜底 + 写后删键
---

# ADR-0057：服务端缓存采用 Cache-Aside + Write-Around

## 状态

已接受（2026-12-25，裁决人：开发者）

## 日期

2026-12-25

## 背景

- ADR-0016 已引入 Redis 作为「可丢失数据」专用组件，预留限流计数、AI 会话上下文缓存、一次性 token、轻量队列四类用途；当前 apps/web 中 Redis 仅承载 Better Auth 会话（ADR-0013），服务层无数据缓存。
- apps/web 服务层为 drizzle 直查 PG，读多写少数据（画像、课表、选项集等）每请求回源。
- cacheComponents 已启用但页面/渲染级缓存未使用；本期缓存位于服务层数据面，与渲染缓存互补不冲突。
- 客户端缓存按 ADR-0033 走 zustand store，本期不动。

## 决策

1. **读路径 Cache-Aside**：服务层读先查 Redis，未命中回源 PG 并回填（带 TTL）。
2. **写路径 Write-Around**：写操作只写 PG，不写缓存；事务提交后主动 DELETE 对应 Redis 键（不存在即为幂等 no-op），下次读回源重建。
3. **范围**：仅 apps/web 服务层（feature/*/service 经 drizzle 的查询）；agent-service 缓存不在本期（ADR-0016 预留，另立 ADR）；客户端缓存不在本期。
4. **纪律沿用**：Redis 只存可重建/可过期数据，持久化事实以 PG 为准（ADR-0016）；缓存键含语言维度防串语言（ADR-0010）；键命名与 TTL 分级由后续实现故事统一封装细化落盘，禁止业务代码绕过封装直读写键。
5. **不引入新依赖**：复用 `config/redis.ts` 单例与 ioredis。

## 备选方案

### 仅 TTL 过期（不写后删键）
- 否决原因：写后读旧值窗口等于 TTL，对一致性要求不可控。

### Read-Through / Write-Through
- 否决原因：写路径需同步维护缓存，复杂度上升；读多写少场景下 Cache-Aside + 写后删键已覆盖需求。

### Next.js `use cache` 渲染缓存
- 否决原因：定位渲染级，失效语义（tag）与服务层数据一致性需求不匹配；后续可叠加使用，不替代本决策。

## 后果

### 正面
- 读命中省 PG 往返；写路径简单直写。
- 删键幂等，失效语义明确。

### 负面
- 首次读未命中回源，冷读慢。
- 写后删键遗漏时靠 TTL 兜底，键约定需统一封装防遗漏。
- Redis 不可用时须降级直查 PG，缓存故障不影响正确性但失去加速。

### 风险
- 热点键并发回源（击穿）本期不加锁，数据量小先观察。
- 键命名漂移由实现故事以唯一读写入口收敛。
