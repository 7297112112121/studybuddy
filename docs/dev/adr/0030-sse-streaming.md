---
title: ADR-0030：AI 流式链路采用 SSE 全链
description: python 服务以 Agent Service 事件流输出，Next 加工后经 SSE 下发，前端经 AI SDK 渲染；不引入 WebSocket/gRPC
---

# ADR-0030：AI 流式链路采用 SSE 全链

## 状态

已接受（2026-12-21 合并 ADR-0031：AI UI 流式渲染采用 AI SDK）

## 日期

2026-11-23（2026-12-21 合并 ADR-0031）

## 背景

- 需求：AI 流式输出 + 前端打字机；数据流向已定前端→Next→python，本决策只选通道协议。
- 约束：前端只连 Next，python 不出内网；近期为单向流式文本，输入走普通请求。
- 需求：流式打字机与生成式 UI（markdown、工具与结构化中间态渲染为组件）；偏好现成库，组件沿用 shadcn/ui。
- 前端只连 Next，消费加工后的 SSE 流。

## 决策

### 服务端流式链路（原 ADR-0030）

1. python 以 Agent Service 会话事件流输出；
2. Next Route Handler 以 ReadableStream 拉内网流，经 Better Auth 鉴权与加工（事件重组）下发前端并关闭代理缓冲；
3. 前端 fetch 流式读取渲染打字机，输入走普通 POST；
4. 不引入 WebSocket/gRPC；双向实时需求出现时另立 ADR 追加。

### 前端流式渲染：AI SDK（原 ADR-0031）

1. useChat 承载聊天流与打字机，message parts 承载生成式 UI，useObject 承载结构化流；
2. transport 指向自有 Route Handler，转换由 Next 加工层承载；
3. AI SDK 代码以随包、版本匹配文档为真源，禁止凭记忆书写；落后 major 先提升级；
4. 钉住具体 minor，major 升级逐次评估；
5. 不引入第二套聊天组件库。

## 备选方案

### WebSocket 全链
- 优点：双向实时，兼容语音/打断。
- 缺点：handler 层官方明示不可行，自建 ws 破坏单镜像部署。
- 否决原因：与部署形态冲突。

### gRPC 内网 + SSE 出口
- 优点：强类型契约，双向流。
- 缺点：双协议栈，Node 侧带原生依赖。
- 否决原因：复杂度与初期规模不匹配。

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
- 全链零额外协议栈，两端流式一等支持；断线回放由 Agent Service 内建。
- 生成式 UI 开箱可用，转换收敛在加工层。

### 负面
- SSE 单向，双向实时能力缺位；Next 中转需自处理缓冲与事件适配。
- 需熟悉 message parts 心智；加工层转换是自维护代码。

### 风险
- 中转缓冲内存占用需实现期验证。
- AI SDK 迭代极快，随包文档纪律必须长期执行。