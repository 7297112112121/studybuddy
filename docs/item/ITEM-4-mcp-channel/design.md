---
title: "设计决策记录: ITEM-4 AI 通道"
description: MCP 通道设计决策理由(代码即设计,结构见代码)
sidebar_position: 42
version: 1.0
status: confirmed
created: 2026-12-25
last_updated: 2026-12-25
---

# 设计决策记录: ITEM-4 AI 通道

> 只记当初为什么这样设计;结构由代码承载(registry.ts/骨架/全红靶),不复述 proposal/story。

## 1. 约束(承接 proposal D-01~D-05)

| # | 约束 | 来源 |
| - | ---- | ---- |
| C-01 | 官方 SDK,禁手写协议子集 | proposal D-01 |
| C-02 | 复用 CLI Bearer token,凭证单一 | proposal D-02 |
| C-03 | 工具面全开含删除与类型管理 | proposal D-03/D-04 |
| C-04 | 参数校验单一真源=两域 zod,handler 直调用例层 | R-01/R-02/代码目录纪律 |

## 2. 关键决策

| # | 决策 | 备选(否决理由) | 未考虑到的盲区 |
| - | ---- | -------------- | -------------- |
| D-01 | stateless 每请求一实例(createMcpHandler 默认语义) | 会话式 streamable HTTP(多进程状态管理无收益,1-3 人团队) | SDK 2.4 的 legacy 兼容腿默认 stateless 且 GET/DELETE 405——route 只挂 POST 与实装核对一致 |
| D-02 | userId 经工厂闭包注入工具 handler,不走 authInfo 透传 | authInfo 透传(SDK 明言 strict pass-through,塞业务语义进协议字段属滥用) | 无 |
| D-03 | 单测靶直测 registry 声明面,不建 InMemory 双层靶 | SDK InMemoryTransport 往返(属接口语义,重复建靶) | 无 |
| D-04 | route.ts 仅 POST 导出 | 三方法全导出(stateless 默认 405 语义自答) | 无 |

## 3. 实装核对记录(不信任训练集)

- `@modelcontextprotocol/server@2.4.0` 实装源码核对:exports=`.`/`./stdio`/validators;`createMcpHandler(factory, options)` 返回 web 标准 `{fetch}` 对象,与 Next 16 route handler 同形;`registerTool(name, {title,description,inputSchema: z.object}, cb)` 支持 zod 4(zod ^4.2.0 同源);stateless 默认、认证不内置(authInfo strict pass-through)——训练数据中 1.x API(Server 类构造+sessionIdGenerator 手写)已不适用。

## 4. 确认记录

| 日期 | 事项 | 结论 |
| ---- | ---- | ---- |
| 2026-12-25 | 步骤 1/2 暂停门(数据流向+模块划分,新建) | 开发者批准 |
| 2026-12-25 | proposal 四项澄清(D-01~D-04) | 当轮裁决 |
