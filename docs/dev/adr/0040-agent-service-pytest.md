---
title: ADR-0040：agent-service 测试基建采用 pytest
description: python 侧单测唯一经 pytest + pytest-asyncio,async 测试 auto 模式;不引入第二测试框架
---

# ADR-0040：agent-service 测试基建采用 pytest

## 状态

已接受

## 日期

2026-12-08

## 背景

- `extra_agent_tools` 工厂存在分支语义（取数失败空清单、未注册 key 跳过、mcp 失败跳过、两臂正常装配），需要单测承载场景法用例。
- 工厂与适配器均为 async 链，框架须原生支持 async 用例。
- 主应用单测轨已定 Vitest，跨语言不可行，python 标准框架为 pytest。

## 决策

1. 框架唯一：pytest；async 经 pytest-asyncio（`asyncio_mode = "auto"`，不写装饰器）；
2. 版本随 uv.lock，归入 `[dependency-groups] dev`，不入运行镜像；
3. 测试目录 `agent-service/tests/`，桩接边界：adapters 取数与框架构件（MCPClient）为桩面，registry 为真值表；
4. 不引入第二测试框架、不做覆盖率集成。

## 备选方案

### unittest（标准库）
- 优点：零依赖。
- 缺点：async 支持繁琐，桩接/参数化插件弱。
- 否决原因：场景法用例桩接与参数化成本显著更高。

## 后果

### 正面
- 工厂分支语义有单测承载。

### 负面
- dev 依赖组新增 pytest/pytest-asyncio。

### 风险
- 桩接边界需随工厂与适配器演进同步维护。
