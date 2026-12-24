---
title: ADR-0033：客户端数据层采用 store 居中与统一 HTTP 接口
description: 持有层 zustand，读写走统一接口；原 ADR-0025 Route Handler + Server Actions 方案已取代
---

# ADR-0033：客户端数据层采用 store 居中与统一 HTTP 接口

## 状态

已接受（2026-12-21 合并 ADR-0009：客户端状态管理采用 zustand、ADR-0025：客户端数据层采用 Route Handler + Server Actions）

## 日期

2026-11-24（2026-12-21 合并 ADR-0009、ADR-0025）

## 背景

- 服务端数据需统一订阅与失效收拢。
- 无 SEO 诉求；单一流约束：服务端通路只一条。
- 客户端存在跨组件的会话内状态：AI 对话输入态与草稿、学习计时器、面板开合等高频交互状态。
- 服务端数据的客户端持有层已定：store 经统一 HTTP 接口读写服务端数据并承担失效编排，状态库同时承载 UI 态与服务端数据，失效纪律是 store 层的长期负担。
- 原 ADR-0025 背景：个位数端点（轮询、乐观更新、突变）；Server Actions 串行分发均 POST，无 GET 缓存。其决策（RSC 直读服务层、Server Actions 突变、Handler 查询）已被本 ADR 取代，不再有效。

## 决策

1. 组件只订阅 store；自写 Route Handler（src/app/api/）路由逻辑层落库，逐端点鉴权、zod 复验；
2. 持有层 zustand（v5）按业务域切片（切片模式）；选择器订阅 + shallow 比较作为性能纪律；失效编排归 store；
3. RSC 不取数，页面为薄壳；
4. 错误协议判别联合：`{ok:true,data}|{ok:false,error}`；
5. 不引入 TanStack/SWR；
6. schema 从表结构推导；
7. 跨页面持久偏好（主题等）用 URL 或 localStorage 而非 store。

## 备选方案

### RSC + Server Actions
- 优点：首屏随 HTML 直达。
- 缺点：读写两条形态，无持有层。
- 否决原因：与单一流约束冲突。

### TanStack Query
- 优点：失效编排一等 API。
- 缺点：与 zustand 重叠。
- 否决原因：真源已定 zustand。

### SWR
- 优点：体积小。
- 缺点：编排弱。
- 否决原因：同 TanStack Query。

### 全走 Server Actions
- 优点：类型全程推断。
- 缺点：均 POST，无法承载流式轮询。
- 否决原因：统一接口需承载读写流。

### React Context
- 优点：零依赖。
- 缺点：任意值变化触发消费子树重渲染，拆分 Context 的颗粒度维护成本高。
- 否决原因：计时器、输入态等高频更新场景性能表现差。

### Redux Toolkit
- 优点：生态与调试工具成熟，协作约定强。
- 缺点：样板代码多，对本项目的状态规模过重。
- 否决原因：状态复杂度未达到需要 RTK 的层级。

### Jotai
- 优点：原子化模型优雅，与 React 19 配合好。
- 缺点：与 zustand 能力高度重叠，社区规模略小。
- 否决原因：二者择一即可，zustand 的生态与认知度更高。

## 后果

### 正面
- 单一数据流，读写同构；端到端类型链保持。
- 极简 API、小体积、无 Provider 嵌套，组件树干净；选择器订阅精确控制重渲染，适配计时器等高频场景。

### 负面
- 首屏不随 HTML 直达，放弃 SEO。
- 安全边界依赖逐端点校验；失效编排自维护。
- 无强制约定，store 划分与持久化边界依赖团队纪律；devtools 时序调试需手动接入（redux-devtools 中间件）。

### 风险
- 失效编排复杂度随域增长；首屏取数时延待验证。
- 「什么都能塞进 store」的蔓延：评审清单加入两条——store 写入一律经统一接口读写动作，禁止组件直连服务端数据；持久偏好不入 store。