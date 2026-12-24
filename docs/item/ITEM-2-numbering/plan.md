---
title: "实施计划与执行记录: ITEM-2 编号分发"
description: 编号域实现的任务池与波次编排
sidebar_position: 23
version: 1.0
status: approved
based_on_proposal: 1.0
based_on_design: 0.1
created: 2026-12-24
last_updated: 2026-12-24
owners:
  - 海渝
related:
  - ./story
  - ./proposal
  - ./design
normative_language: zh-CN
---

# 实施计划与执行记录: ITEM-2 编号分发

> 定位:任务池、波次编排依据与执行记录。任务、契约与测试定义不复制,指针指向 design.md D-xx 与代码路径。

## 1. 任务池(场景与契约/测试映射)

| 任务 | 目标(让哪个测试靶由红变绿) | 场景 | 落点 | 测试靶 |
| ---- | ---------------------------- | ---- | ---- | ------ |
| T-01 | 迁移 SQL 生成(db:generate,执行归开发者)+种子入库后接口轨可运行 | — | src/db/migrations、scripts/seeds/numbering-seed.sql | tests/endpoint/numbering.test.ts |
| T-02 | queries 实装:listNumberingTypes(含 issuedCount 聚合)/listIssuedNumbers(NOT_FOUND 语义) | N-04/N-05/N-10/N-12 | feature/numbering/application/usecases/queries.ts | endpoint N-12/N-10/N-11 |
| T-03 | service 写用例实装:createNumberingType(BR-03 含软删唯一)/deleteNumberingType(BR-05) | N-03/N-04/N-05 | service.ts | unit numbering-service N-03/N-05 + endpoint N-03 |
| T-04 | issueNumber 实装:事务内 FOR UPDATE 锁类型行→算 max(已发,基线)+1→插占用(方案 B,C-02) | N-04/N-05/N-07/N-08 | service.ts | unit N-04/N-05/N-07/N-08 + endpoint N-08/N-09 |
| T-05 | updateNumberingBaseline 实装:BR-06 只增不减 | N-06/N-07 | service.ts | unit N-06 + endpoint N-06/N-07 |
| T-06 | requests 层实装:六请求函数信封复验 | N-15 | feature/numbering/requests.ts | unit numbering-requests |
| T-07 | store 实装:loadTypes/selectType/clearError | N-16 | presentation/store/numbering-slice.ts | unit numbering-store |
| T-08 | 组件对接实装:域错误码折算中文提示(TYPE_KEY_TAKEN/BASELINE_SHRINK/ISSUE_CONFLICT),交互编排保断言 | N-13/N-14/N-06c/N-05c | presentation/components/NumberingPageClient.tsx | unit numbering-page |
| T-09 | 收口:type-check/biome/单测全绿/接口轨绿/dev 冒烟 | — | 全域 | 全部靶 |

## 2. 波次编排

| 波次 | 任务 | 目标 | 落点 | 测试靶 | 执行方式 |
| ---- | ---- | ---- | ---- | ------ | -------- |
| W1 | T-01 | 迁移 SQL 生成(drizzle-kit generate,不执行) | src/db/migrations/ | —(产物) | 主会话 |
| W1 | T-06 | requests 六函数实装 | feature/numbering/requests.ts | unit numbering-requests(3 靶) | 主会话 |
| W1 | T-07 | store loadTypes/selectType/clearError 实装 | presentation/store/numbering-slice.ts | unit numbering-store(2 靶) | 主会话 |
| W2 | T-02 | queries 实装(类型列表+占用列表) | application/usecases/queries.ts | endpoint N-12/N-10/N-11 | 主会话 |
| W2 | T-08 | 组件对接与域错误码文案折算 | presentation/components/NumberingPageClient.tsx | unit numbering-page(4 靶) | 主会话 |
| W3 | T-03 | createNumberingType/deleteNumberingType 实装 | application/usecases/service.ts | unit N-03/N-05 + endpoint N-03 | 主会话 |
| W3 | T-04 | issueNumber 实装(事务 FOR UPDATE 方案 B) | application/usecases/service.ts | unit N-04/N-05/N-07/N-08 + endpoint N-08/N-09 | 主会话 |
| W3 | T-05 | updateNumberingBaseline 实装(BR-06) | application/usecases/service.ts | unit N-06 + endpoint N-06/N-07 | 主会话 |
| W4 | T-09 | 收口:type-check/biome/单测全绿/接口轨绿(视迁移执行)/dev 冒烟 | 全域 | 全部靶 | 主会话 |

波次图:W1(T-01 ∥ T-06 ∥ T-07)→ W2(T-02 ∥ T-08)→ W3(T-03 → T-04 → T-05 串行链)→ W4(T-09)

编排依据:T-01/T-06/T-07 落点互斥且无接口依赖,同波并行;T-08 组件测试 mock store 与 fetch,与 T-02 无接口依赖,但 requests 需先行(W1)保证实装链路;T-03/T-04/T-05 共享 service.ts 落点,归同波串行;收口独立成波。全程主会话直执——域小、靶面 15 条,子 Agent 协调成本高于收益。

### 2.1 计划批准记录

| 版本 | 批准人 | 日期 | 结论 | 修订说明 |
| ---- | ------ | ---- | ---- | -------- |
| 1.0 | 海渝 | 2026-12-24 | 批准 | 迁移与种子授权实现会话代执行(本树开发库),接口轨收口真验 |

## 3. 执行记录

| 日期 | 波次/任务 | 事件 | 内容与原因 | 关联 |
| ---- | --------- | ---- | ---------- | ---- |
| 2026-12-24 | W1/T-01 | 计划内(代执行) | 迁移 20261224153508 生成并经授权执行;种子落 pm 独立库(config 默认 pm,非 studybuddy_w3) | L-01 核销 |
| 2026-12-24 | W2~W4 | 靶械调整(断言未动) | 接口靶三处基建:next/headers 桩(直调 handler 无 Next 请求作用域,ITEM-1 L-01 同源阻塞)、better-auth Origin 头、自注册固定账户 | L-02 核销/L-06 |
| 2026-12-24 | W2/T-02 | 代码修正 | listIssuedNumbers 软删类型占用只读可见,对齐 design 4.2 状态不变量(初实现误归 NOT_FOUND) | design 4.2 |

## 4. 遗留项

| # | 遗留项 | 类别 | 原因 | 去向 |
| - | ------ | ---- | ---- | ---- |
| L-01 | ~~迁移执行与种子执行~~ 已核销(2026-12-24 授权代执行,pm 库);部署环境复执行归 L-05 | 已核销 | — | L-05 |
| L-02 | ~~接口轨绿验证~~ 已核销(2026-12-24 接口轨 10/10 绿) | 已核销 | — | — |
| L-03 | 外键 onDelete 策略显式化(现 no action) | 未考虑到 | 软删裁决使物理删除无入口(B-01) | 后续故事如加物理清理再定 |
| L-04 | 类型列表是否展示最大已发号列 | 待确认 | 展示密度取舍(B-02) | 实现期默认不展示 |
| L-05 | 种子 SQL 执行挂点并入 run 技能/部署编排 | 待后续故事 | run 技能适配(ITEM-1 遗留同源) | 部署故事 |
| L-06 | dev-user.sql 为 apps/web 库形态(email/role 列),与 pm 精简 auth-schema 不匹配;接口靶已改自注册固定账户,自托管部署需 pm 形态种子账户 SQL | 未及处理 | worktree 脚本种子步骤对 pm 独立库无感知 | 部署故事(与 L-05 同批) |

## 5. 收束记录

| 项目 | 结论 |
| ---- | ---- |
| 计划完成度 | T-01~T-09 全部完成,W1→W4 依序收波 |
| 收口验证 | 单测 37/37 绿(新增 15 靶红→绿);接口轨 10/10 绿(真实 PG pm 库,含 AC-3 并发取号);type-check ✓;biome 0 错;dev 冒烟 /numbering 渲染+登录页 200 |
| 设计回流 / 遗留 | 无设计回流(T-02 修正为对齐既有不变量);遗留 L-01~L-06 |
| 收束日期 | 2026-12-24 |
