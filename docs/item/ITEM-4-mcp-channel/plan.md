---
title: "实施计划与执行记录: ITEM-4 AI 通道"
description: MCP 通道实施计划初稿(设计期任务池)
sidebar_position: 41
version: draft
status: draft
created: 2026-12-25
last_updated: 2026-12-25
---

# 实施计划: ITEM-4 AI 通道

> 承接 design.md(代码即设计产物:registry.ts 契约/全红靶 S-01~S-08/骨架/本文件任务池)。波次编排与批准记录由 plan_and_implement 落定。

## 1. 任务池

| # | 任务 | 波次(建议) | 产物 | 验证靶 | 执行窗 |
| - | ---- | ---- | ---- | ------ | ------ |
| T-01 | 依赖声明(apps/pm 加 @modelcontextprotocol/server 2.4.0)+ SDK×Next16 兼容探针 | W1 | package.json/pnpm install | initialize 往返可达 | 主会话 |
| T-02 | handleMcpRequest:Bearer 前置+stateless fetch 接线 | W1 | infrastructure/handle-request.ts | S-08 | 主会话 |
| T-03 | buildMcpServer:registry→registerTool 接线 | W1 | infrastructure/mcp-server.ts | S-01 经 wiring | 主会话 |
| T-04 | 条目域 5 工具实装(list/get/create/save/delete) | W2 | registry.ts entryToolSpecs | S-01/02/04/05/07 | 主会话 |
| T-05 | 错误归一 toToolErrorOutcome | W2 | application/error-mapping.ts | S-03 | 主会话 |
| T-06 | 编号域 6 工具实装(types/baseline/issue/issued) | W3 | registry.ts numberingToolSpecs | S-01/06 | 主会话 |
| T-07 | 接口轨:原生 JSON-RPC 直调 /api/mcp(初始化→tools/list→tools/call,token 认证) | W3 | tests/endpoint/mcp-channel.test.ts | 接口靶 | 主会话 |
| T-08 | 收口:全绿+type-check+lint+dev 冒烟 | W4 | — | 全量靶 | 主会话 |

## 1.1 波次编排(plan_and_implement 落定)

| 波次 | 任务 | 并行判据核对 | 全绿门 |
| ---- | ---- | ------------ | ------ |
| W1 | T-01→T-02→T-03 串行 | 同链共享 handle-request/mcp-server 与 package.json,拿不准就串行 | S-08 绿+探针 initialize 往返可达+S-01 经 wiring |
| W2 | T-04 ∥ T-05 | registry.ts(entryToolSpecs)与 error-mapping.ts 无共享落点,无接口依赖 | S-01/02/04/05/07+03 全绿 |
| W3 | T-06 ∥ T-07 | registry.ts(numberingToolSpecs)与新增接口轨文件无共享落点 | S-06 绿+接口靶绿 |
| W4 | T-08 收口 | — | 8/8 单测+接口靶+type-check+lint+dev 冒烟 |

**编排依据**:依赖链(先接线后工具)、共享文件(registry.ts 分段分波)、接口轨需真实 PG(env 前置于 W3 执行段)。

### 批准记录

| 日期 | 批准人 | 波次表 | 备注 |
| ---- | ------ | ------ | ---- |
| 2026-12-25 | 海渝 | 1.0 | W1 动工 |

## 2. 执行记录

| 波次 | 任务 | 结论 | 证据 |
| ---- | ---- | ---- | ---- |
| W1 | T-01 依赖+探针/T-02 认证前置/T-03 接线 | ✓ S-08 绿;探针 initialize SSE 往返可达(serverInfo studybuddy-pm)+no-token 401;type-check ✓ | 探针 curl 记录(走查日志);mcp-probe-dev2.log |
| W1 顺手项 | pm 库迁移差量补齐:cli_token 表缺(ITEM-3 迁移未入共享 pm 库),旧 journal(drizzle)3 条移植 drizzle_pm 后补应用 closed_spot;探针 token 经 cli_token 直插 | ✓ journal=4 | psql 记录 |
| W2 | T-04 条目 5 工具 ∥ T-05 错误归一 | ✓ S-01/02/03/04/05/07 绿(6/8) | vitest |
| W3 | T-06 编号 6 工具 ∥ T-07 接口轨 | ✓ 单测 8/8 绿;接口靶 5/5 绿(M-01~05;B-02 原生 JSON-RPC;Accept 头须含 event-stream,SDK 406 门) | vitest endpoint |
| W4 | T-08 收口 | ✓ 单测 67/67(全仓)、type-check ✓、biome 89 文件干净、dev 冒烟(HTTP tools/list=11+list_entries 真调用) | 全量验证记录 |

## 3. 设计裁定记录

| # | 裁定 | 理由 |
| - | ---- | ---- |
| B-01 | 单测靶直测 registry 声明面与 handler 透传,wiring 经 S-08+接口轨覆盖 | SDK InMemory 往返属接口语义,不重复建双层靶 |
| B-02 | 接口轨用原生 JSON-RPC 直调而非 SDK Client | 端点直调纪律,免引入客户端依赖 |
| B-03 | route.ts 仅 POST;GET/DELETE 由 SDK stateless 语义 405 应答 | createMcpHandler 默认语义(实装核对) |

## 4. 遗留项

| # | 遗留项 | 类别 | 原因 | 去向 |
| - | ------ | ---- | ---- | ---- |
| L-01 | AI 客户端配置文档(MCP server 接入指引) | 待补 | 文档面归部署段 | 部署段(ITEM-1 L-07) |
| L-02 | 工具调用审计报表 | 延后 | proposal 1.3 | 按需另立 |

## 5. 收束记录

| 项目 | 结论 |
| ---- | ---- |
| 实现收口 | 2026-12-25,四波全收:单测 67/67、接口靶 5/5、type-check ✓、biome 干净、dev 冒烟过 |
| 提交 | apps/pm 全部产出未提交(归开发者/worktree-pr) |
| 遗留更新 | L-01/L-02 如上;无新增 |


