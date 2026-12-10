---
title: ADR-0030：AI 流式链路采用 SSE 全链
description: python 服务以 Agent Service 事件流输出，Next 加工后经 SSE 下发；不引入 WebSocket/gRPC
---

# ADR-0030：AI 流式链路采用 SSE 全链

## 状态

已接受

## 日期

2026-11-23

## 背景

- 需求：AI 流式输出 + 前端打字机；数据流向已定前端→Next→python，本决策只选通道协议。
- 约束：前端只连 Next，python 不出内网；近期为单向流式文本，输入走普通请求。

## 决策

1. python 以 Agent Service 会话事件流输出；
2. Next Route Handler 以 ReadableStream 拉内网流，经 Better Auth 鉴权与加工（事件重组）下发前端并关闭代理缓冲；
3. 前端 fetch 流式读取渲染打字机，输入走普通 POST；
4. 不引入 WebSocket/gRPC；双向实时需求出现时另立 ADR 追加。
## 备选方案
### WebSocket 全链
- 优点：双向实时，兼容语音/打断。
- 缺点：handler 层官方明示不可行，自建 ws 破坏单镜像部署。
- 否决原因：与部署形态冲突。
### gRPC 内网 + SSE 出口
- 优点：强类型契约，双向流。
- 缺点：双协议栈，Node 侧带原生依赖。
- 否决原因：复杂度与初期规模不匹配。
## 后果
### 正面
- 全链零额外协议栈，两端流式一等支持。
- 断线回放由 Agent Service 内建。
### 负面
- SSE 单向，双向实时能力缺位。
- Next 中转需自处理缓冲与事件适配。
### 风险
- 中转缓冲内存占用需实现期验证。
