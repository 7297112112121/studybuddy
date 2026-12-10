---
title: ADR-0029：AI 服务框架采用 AgentScope 2.0
description: 隔离与多提供方内建承载
---

# ADR-0029：AI 服务框架采用 AgentScope 2.0

## 状态

已接受

## 日期

2026-11-23

## 背景

- 需求：ReAct 循环、工具技能、长期记忆、隔离、多提供方（DeepSeek 等必备）；「开箱即用」为硬性偏好。
- python 服务与 Next.js 同 compose 编排。

## 决策

1. ReActAgent 承载推理循环，Toolkit 注册工具（含MCP）与技能；
2. 记忆用 Mem0Middleware（mem0 OSS），存取经 Next 内网 API；
3. 启用用户/会话级隔离，对接 Better Auth；
4. 模型经 Credential 配置，禁止硬编码；
5. 钉 2.x minor，升级核对 breaking change。
## 备选方案
### Pydantic AI
- 优点：提供方最全。
- 缺点：记忆与隔离不在盒内。
- 否决原因：与「开箱即用」冲突。
### OpenAI Agents SDK
- 优点：开箱即用。
- 缺点：一等支持仅 OpenAI。
- 否决原因：多提供方是硬约束。
### LangGraph
- 优点：自由度最高。
- 缺点：基建需自行组装。
- 否决原因：组装成本与偏好冲突。
### Microsoft Agent Framework
- 优点：Azure 一等支持。
- 缺点：生态中心在 Azure。
- 否决原因：部署无 Azure 依赖。
## 后果
### 正面
- 能力点全部内建承载。
### 负面
- 黑盒面大，定制需读源码。
### 风险
- mem0 记忆质量需实现期验证。
