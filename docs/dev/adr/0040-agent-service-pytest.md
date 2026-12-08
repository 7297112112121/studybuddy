---
title: ADR-0040：agent-service 测试基建采用 pytest
description: python 侧单测唯一经 pytest + pytest-asyncio,async 测试 auto 模式;不引入第二测试框架
---

# ADR-0040：agent-service 测试基建采用 pytest

## 状态

已接受（Accepted）

## 日期

2026-12-08

## 背景

- 工具管理特性落地后，python 侧 `extra_agent_tools` 工厂存在分支语义（装配取数失败空清单、未注册 key 跳过、mcp 连接失败跳过、两臂正常装配），需要单测承载场景法用例；此前 agent-service 无 python 测试基建。
- 工厂与适配器均为 async 函数链，测试框架须原生支持 async 用例。
- 前端/主应用单测轨已定 Vitest（ADR-0012），跨语言同框架不可行，python 生态标准测试框架为 pytest。

## 决策

1. 测试框架唯一：pytest；async 用例经 pytest-asyncio（`asyncio_mode = "auto"`，不逐例写装饰器）；
2. 版本随 uv.lock，归入 `[dependency-groups] dev`（uv sync 默认装 dev 组，不入运行镜像依赖）；
3. 测试目录 `agent-service/tests/`，桩接边界对齐 TS 侧纪律：adapters 取数与框架构件（MCPClient）为桩面，registry 为真值表；
4. 不引入第二测试框架、不做覆盖率工具集成（需要时另立 ADR）。

## 备选方案

### unittest（标准库）

- 优点：零依赖。
- 缺点：async 支持需 `IsolatedAsyncioTestCase` 且断言/夹具形态繁琐，生态插件（桩接、参数化）弱于 pytest。
- 否决原因：场景法用例的桩接与参数化成本显著高于 pytest，零依赖收益在 dev 组不进运行镜像的前提下不成立。
