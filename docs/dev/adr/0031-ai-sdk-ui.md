---
title: ADR-0031：AI UI 流式渲染采用 AI SDK
description: useChat 承载聊天流，message parts 承载生成式 UI
---

# ADR-0031：AI UI 流式渲染采用 AI SDK

## 状态

已接受

## 日期

2026-11-23

## 背景

- 需求：流式打字机与生成式 UI（markdown、工具与结构化中间态渲染为组件）；偏好现成库，组件沿用 shadcn/ui。
- 前端只连 Next，消费加工后的 SSE 流。

## 决策

1. useChat 承载聊天流与打字机，message parts 承载生成式 UI，useObject 承载结构化流；
2. transport 指向自有 Route Handler，转换由 Next 加工层承载；
3. AI SDK 代码以随包、版本匹配文档为真源，禁止凭记忆书写；落后 major 先提升级；
4. 钉住具体 minor，major 升级逐次评估；
5. 不引入第二套聊天组件库。
## 备选方案
### assistant-ui
- 优点：组件级开箱。
- 缺点：0.x 未到 1.0。
- 否决原因：核心价值与 AI SDK 重叠。
### AgentScope 配套前端
- 优点：与事件流零转换。
- 缺点：示例级前端，风格不受控。
- 否决原因：与「前端只连 Next」冲突。
### 自研 hook
- 优点：零新增依赖。
- 缺点：部件协议、流状态机、重连全自建。
- 否决原因：违背「现成库优先」。
## 后果
### 正面
- 生成式 UI 开箱可用，转换收敛在加工层。
### 负面
- 需熟悉 message parts 心智；加工层转换是自维护代码。
### 风险
- AI SDK 迭代极快，随包文档纪律必须长期执行。
