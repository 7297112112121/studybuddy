---
title: ADR-0013：认证与会话采用 Better Auth
description: better-auth 1.7，数据自持
---

# ADR-0013：认证与会话采用 Better Auth

## 状态

已接受

## 日期

2026-11-12

## 背景

- 认证需低摩擦集成 Next.js 16 + Drizzle + Redis；敏感数据自持。
- MVP 邮箱密码 + OAuth 起步；TypeScript strict。

## 决策

采用 better-auth（v1.x，MIT），锁 minor，补丁即时跟进：

- drizzleAdapter 复用 Drizzle schema，会话表与业务同库迁移。
- catch-all 路由挂端点；RSC / Server Action 经 `auth.api.getSession` 鉴权。
- 缓存限流走 secondaryStorage；2FA、组织按插件启用。

## 备选方案

### Auth.js / NextAuth v5
- 优点：官方默认。
- 缺点：v5 长期 beta。
- 否决原因：安全关键域不压 beta。

### Clerk
- 优点：托管接入最快。
- 缺点：商业计费，数据存第三方。
- 否决原因：数据自主权优先。

### Lucia
- 优点：薄库源码可读。
- 缺点：2025-03 已废弃。
- 否决原因：不再维护。

### 完全自建
- 优点：完全可控。
- 缺点：安全坑全要自踩。
- 否决原因：安全自证成本过高。

## 后果

### 正面
- 数据留自有 PG；RSC 取会话官方支持。

### 负面
- minor 升级需全量回归；通告升级成常规。

### 风险
- CI 每周漏洞扫描，配置逐项评审；上游失效可回退。
