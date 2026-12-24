---
title: ADR-0056：AI 通道采用 MCP 官方 SDK
description: @modelcontextprotocol/server 2.4，apps/pm 内置 /api/mcp streamable HTTP 端点，复用 Bearer token 认证
---

# ADR-0056：AI 通道采用 MCP 官方 SDK

## 状态

已接受（Accepted）

## 日期

2026-12-25

## 背景

- ITEM-4(story.md)要求 AI 经管理软件的 MCP 工具直接查改文档技能、按类型取号。
- 业务能力零缺口:ITEM-1 内容域与 ITEM-2 编号域的应用层用例全部就位,缺口仅在协议端点。
- 新增依赖属技术选型,经人工审(编码实现规则);proposal 2026-12-25 批准(D-01/D-05)。
- 仓库锁内 `@modelcontextprotocol/server@2.4.0` 仅作为 shadcn CLI 传递依赖存在,无应用实装先例。

## 决策

apps/pm 新增依赖 `@modelcontextprotocol/server`(版本与锁内 2.4.0 对齐,zod 4.6.7 同源),MCP 服务端点为 `apps/pm/src/app/api/mcp/route.ts`,传输形态 streamable HTTP。认证复用 ITEM-3 的 Bearer token 通道(`withTokenApiContract` 语义),凭证与「CLI 令牌」区块共用。工具参数校验直接复用两域 zod schema(R-01),失败经 ApiError 契约码归一为 MCP 错误响应(R-02)。工具实现直调应用层用例,禁止绕过 service 层。

工具面:条目域 list_entries/get_entry/create_entry/save_entry/delete_entry + 编号域 list_types/create_type/delete_type/set_baseline/issue_number/list_issued(全开,开发者裁决 D-03/D-04)。

## 备选方案

### 手写 MCP 协议子集(JSON-RPC over HTTP,零依赖)
- 优点:零新依赖,协议面完全可控。
- 缺点:initialize/tools 能力协商、SSE 流控、协议版本演进全部自维护;与官方客户端兼容性风险长期存在。
- 否决原因:协议适配不是本项目业务,自维护成本无对价收益。

### stdio 独立进程 MCP 服务
- 优点:与 Next 运行时完全解耦。
- 缺点:多进程部署形态、独立配置与生命周期管理,自托管场景多一个守护单元。
- 否决原因:streamable HTTP 端点单进程承载即可;保留为 SDK×Next16 运行时不兼容时的回流降级方案(proposal 5.2)。

## 后果

- AI 客户端(Claude Code 等)以 streamable HTTP + Bearer header 直连 `/api/mcp`;
- 协议兼容演进由官方 SDK 版本升级承载,升级时核对 zod 同源约束;
- 若 SDK 与 Next 16 App Router 运行时不兼容,停手回流 proposal 改道,不私自变更传输形态。

## 关联

- proposal:docs/item/ITEM-4-mcp-channel/proposal.md(D-01/D-05)
- 上游:ADR-0006(drizzle)、ITEM-3 token 通道
