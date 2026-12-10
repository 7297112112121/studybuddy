---
title: ADR-0033：客户端数据层采用 store 居中与统一 HTTP 接口
description: 持有层 zustand，读写走统一接口
---

# ADR-0033：客户端数据层采用 store 居中与统一 HTTP 接口

## 状态

已接受

## 日期

2026-11-24

## 背景

- 服务端数据需统一订阅与失效收拢。
- 无 SEO 诉求；单一流约束：服务端通路只一条。

## 决策

1. 组件只订阅 store；自写 Route Handler（src/app/api/）路由逻辑层落库，逐端点鉴权、zod 复验；
2. 持有层 zustand 按业务域切片，失效编排归 store；
3. RSC 不取数，页面为薄壳；
4. 错误协议判别联合：`{ok:true,data}|{ok:false,error}`；
5. 不引入 TanStack/SWR；
6. schema 从表结构推导。
## 备选方案
### RSC + Server Actions
- 优点：首屏随 HTML 直达。
- 缺点：读写两条形态，无持有层。
- 否决原因：与单一流约束冲突。
### TanStack Query
- 优点：失效编排一等 API。
- 缺点：与 zustand 重叠。
- 否决原因：真源已定 zustand。
### 全走 Server Actions
- 优点：类型全程推断。
- 缺点：均 POST，无法承载流式轮询。
- 否决原因：统一接口需承载读写流。
## 后果
### 正面
- 单一数据流，读写同构。
- 端到端类型链保持。
### 负面
- 首屏不随 HTML 直达，放弃 SEO。
- 安全边界依赖逐端点校验。
- 失效编排自维护。
### 风险
- 失效编排复杂度随域增长。
- 首屏取数时延待验证。
