---
title: "实施计划与执行记录: AXY-66 系统预定义 agent 更新确认覆盖"
description: "系统定义不一致时的更新标识、确认弹窗与覆盖更新的任务池与场景映射"
sidebar_position: 4
version: 1.0
status: done
based_on_proposal: 1.0
based_on_design: 0.1
created: 2026-12-23
last_updated: 2026-12-23
owners:
  - 海渝
related:
  - ./story
  - ./proposal
  - ./design
normative_language: zh-CN
---

# 实施计划与执行记录: AXY-66 系统预定义 agent 更新确认覆盖

> 定位：记录任务池、波次编排依据与执行过程——为什么这样排、据什么判并行或串行、执行中偏离了什么及原因。任务、契约与测试定义不复制，指针指向 design.md D-xx 与代码路径。status：draft（实现计划初稿）→ approved（计划批准门通过）→ done（收束）。

## 1. 任务池（场景与契约 / 测试映射）

| 任务 | 目标（让哪个测试靶由红变绿） | 场景 | 落点 | 测试靶 |
| ---- | ---------------------------- | ---- | ---- | ------ |
| T-01 | 预定义域更新判定纯函数（定义显式提供字段判定，chatConfig 深比）与登记映射读（agentId→presetId）（D-05） | S-02、S-03、S-06 | `src/feature/preset-agent/domain/preset-update.ts`、`src/feature/preset-agent/application/usecases/queries.ts` | `tests/unit/feature/preset-agent/domain/preset-update.test.ts`、`tests/unit/feature/preset-agent/application/usecases/queries.test.ts` |
| T-02 | `GET /api/admin/agents` 逐实例合并 `presetUpdateAvailable`（一致/不一致/定义缺失/普通）（D-01） | S-01、S-02、S-06 | `src/app/api/admin/agents/route.ts` GET | `tests/endpoint/preset-agent-update.test.ts` |
| T-03 | `PATCH /api/admin/agents/[id]` 回执重算 `presetUpdateAvailable`，审计日志补 `presetId` 且不记配置正文（D-02） | S-01、S-11、S-12 | `src/app/api/admin/agents/[id]/route.ts` PATCH | `tests/endpoint/preset-agent-update.test.ts` |
| T-04 | admin store `agent-slice` 覆盖编排：开/关弹窗、确认取当前定义构建整表单载荷（定义提供字段 + 当前绑定/记忆）、成功写回清单与草稿、保存门模型拦截/下游失败留弹窗、定义缺失静默刷新（D-06） | S-01、S-03、S-05、S-06、S-07 | `src/feature/admin/presentation/store/agent-slice.ts` | `tests/unit/feature/admin/presentation/store.test.ts` |
| T-05 | 配置界面更新标识/按钮与确认弹窗实现装配（固定文案、在途禁点、失败条、只读隐藏、普通隐藏）（D-07、D-08） | S-01、S-02、S-04、S-08 | `src/feature/admin/presentation/components/AgentManagerDetailSection.tsx`、`PresetUpdateConfirmDialog.tsx` | `tests/unit/feature/admin/presentation/components/PresetUpdateConfirmDialog.test.tsx`、`AgentManagerPanel.test.tsx` |

场景表:

| 场景 | 名称 | 流类型 | 分叉节点 | 操作与预期 | 对应测试 |
| ---- | ---- | ------ | -------- | ---------- | -------- |
| S-01 | 不一致实例确认覆盖成功 | 基本流 | — | 打开配置界面显示「系统定义有更新」与按钮 → 点击弹确认弹窗 → 确定 → PATCH 覆盖成功、回执写回清单与草稿、标识消失、范围外字段不变 | panel 正例；dialog 打开/确定；store 成功；endpoint GET/PATCH；domain 全等 |
| S-02 | 配置一致不显示更新入口 | 备选流（业务状态约束·适用） | 判定一致 | 定义提供字段与实例全等 → 不显示标识与按钮；回执/清单 `presetUpdateAvailable=false` | domain 全等/一致；endpoint GET；panel 一致反例；dialog 关闭 |
| S-03 | 定义省略字段不比对不覆盖 | 备选流（业务状态约束·适用） | 载荷构建 | 省略 systemPrompt/chatConfig → 不参与比对；覆盖载荷不含省略字段 | domain 省略两例；store 省略字段载荷；endpoint GET 一致 |
| S-04 | 权限拒绝 | 备选流（权限·适用） | 入口鉴权/只读 | 未登录/非管理员 GET/PATCH → 401/403；非属主只读项不呈现更新入口 | 既有 `admin-agents.test.ts` 权限门回归；panel 只读反例 |
| S-05 | 未绑模型被保存门拦截 | 备选流（参数校验·适用） | 覆盖保存提交 | 确认后 PATCH 返回 `INVALID_INPUT`+`fieldErrors.modelConfigId` → 弹窗呈绑定提示、清单与草稿不变 | store 模型拦截；dialog modelMissing 呈现 |
| S-06 | 定义条目已移除 | 备选流（业务状态约束·适用） | 判定/确认取值 | GET/PATCH 回执 `presetUpdateAvailable=false` 不报错；确认时定义缺失静默关闭弹窗并刷新清单不提交 | endpoint GET removed；endpoint PATCH missing；store 缺失刷新 |
| S-07 | 下游依赖异常 | 异常流（下游依赖异常·适用） | PATCH 失败 | 覆盖失败 → 留弹窗呈失败条，清单与草稿不写回 | store 下游失败；dialog failed 呈现 |
| S-08 | 重复提交/在途双击 | 备选流（重复提交·适用） | 确认在途 | 覆盖请求在途确认钮禁用防双发；服务端重复覆盖等价最后一次 | dialog 在途禁用；服务端幂等由整表单覆盖语义保证 |
| S-09 | 唯一冲突 | 不适用 | — | 覆盖不改来源登记唯一键（presetId+userId / agentId），无唯一键写入 | — |
| S-10 | 目标数据不存在 | 异常流（目标数据不存在·适用） | PATCH 目标 | 覆盖目标不存在 → 既有 `AGENT_MISSING` 归一失败，弹窗失败态 | 既有 `admin-agents.test.ts` 缺失码回归；store 失败分支 |
| S-11 | 管理员手动保存回执重算 | 备选流（业务状态约束·适用） | PATCH 回执 | 手改为与定义不同配置 → 回执 `presetUpdateAvailable=true`；改回一致 → false | endpoint PATCH 手动不一致例/覆盖一致例 |
| S-12 | 覆盖审计留痕 | 备选流（审计·适用） | 覆盖成功 | 审计日志含 presetId/agentId/operatorId/changedFields，不含配置正文 | endpoint 覆盖审计例 |
| — | 并发 | 不适用 | — | 管理端单管理员编辑场景，无乐观锁/并发写约定（同 AXY-65） | — |

覆盖度复核：S-01~S-12 逐行有对应新增红靶或既有绿靶回归；新增红靶（单元 26：domain 7、queries 1、store 7、dialog 6、panel 5；接口 4，共 30 例）均对应 S-01/S-02/S-03/S-05/S-06/S-07/S-08/S-11/S-12，无孤儿场景/孤儿测试；S-04/S-10 由既有权限与缺失码绿靶回归覆盖。

## 2. 波次编排

| 波次 | 任务 | 目标 | 落点 | 测试靶 | 执行方式 |
| ---- | ---- | ---- | ---- | ------ | -------- |
| 1 | T-01 | 预定义域更新判定与登记映射读 | `src/feature/preset-agent/domain/preset-update.ts`、`src/feature/preset-agent/application/usecases/queries.ts` | `tests/unit/feature/preset-agent/domain/preset-update.test.ts`、`tests/unit/feature/preset-agent/application/usecases/queries.test.ts` | 主会话 |
| 2 | T-02 | GET `/api/admin/agents` 合并 `presetUpdateAvailable` | `src/app/api/admin/agents/route.ts` GET | `tests/endpoint/preset-agent-update.test.ts` | 主会话 |
| 2 | T-03 | PATCH `/api/admin/agents/[id]` 回执重算与审计补 `presetId` | `src/app/api/admin/agents/[id]/route.ts` PATCH | `tests/endpoint/preset-agent-update.test.ts` | 主会话（与 T-02 共享测试文件，波内顺序执行） |
| 3 | T-04 | admin store 覆盖更新确认编排 | `src/feature/admin/presentation/store/agent-slice.ts` | `tests/unit/feature/admin/presentation/store.test.ts` | 主会话 |
| 3 | T-05 | 配置界面更新标识/按钮与确认弹窗实现 | `src/feature/admin/presentation/components/AgentManagerDetailSection.tsx`、`PresetUpdateConfirmDialog.tsx` | `tests/unit/feature/admin/presentation/components/PresetUpdateConfirmDialog.test.tsx`、`AgentManagerPanel.test.tsx` | 主会话 |

波次图：

```text
波次 1: T-01
           │
           ▼
波次 2: T-02 ──▶ T-03（共享 endpoint 测试文件，串行）
           │
           ▼
波次 3: T-04 ∥ T-05（落点与接口签名独立）
```

编排依据：T-01 的 `isPresetDefinitionInSync` 与 `listPresetRegistryEntries` 是 T-02/T-03 的直接依赖，单独为首波；T-02 与 T-03 落点路由文件不同，但共用 `tests/endpoint/preset-agent-update.test.ts`，按并行判据共享落点不放并行，归同波由主会话顺序执行；T-04 与 T-05 落点（store / 组件）无共享文件、无接口依赖（骨架已固定 props/store 签名）、无 schema 变更，可同波并行，由主会话按 T-04 → T-05 顺序落地以收敛波内改动。

### 2.1 计划批准记录

| 版本 | 批准人 | 日期 | 结论 | 修订说明 |
| ---- | ------ | ---- | ---- | -------- |
| 1.0 | 海渝 | 2026-12-23 | 批准 | 波次编排初版 |

## 3. 执行记录

> 只登记偏离计划或触碰设计的动作（设计小修正经确认、设计缺陷回流、波次重排、测试判废）；计划内执行不逐条登记。

| 日期 | 波次 / 任务 | 事件 | 内容与原因 | 关联 |
| ---- | ----------- | ---- | ---------- | ---- |
| 2026-12-23 | 波次 2 / T-02 | 测试夹具小修正（开发者已确认） | GET 用例两条 `helper-agent` 登记行同属 `ADMIN_ID`，触发 `preset_agent_registry_preset_user_unique` 唯一约束；`seedRegistryRow` 增可选 `userId`，`inconsistentId` 归属 `OTHER_ADMIN_ID`，断言未改 | D-01、契约无变 |
| 2026-12-23 | 收口 | 补充单测拉分（step 3 允许） | `queries.ts` 单文件变异分 54.55 低于 70：`queries.test.ts` 新增 2 例（清单透出定义配置、登记投影列读取），既有断言未改；复跑 86.36 | D-05 |
| 2026-12-23 | 收口 | CI 接口测试隔离修复 | 新增 endpoint 用例与既有 `preset-agents.test.ts` 并发共享真实 PG 时，既有用例 `db.delete(presetAgentRegistry)` 清掉本测试登记行（并读到本测试残留行）；`vitest.config.endpoint.mts` 增 `fileParallelism: false`，非测试断言变更 | D-01、既有 endpoint 用例 |

## 4. 遗留项

| # | 遗留项 | 类别 | 原因 | 去向 |
| - | ------ | ---- | ---- | ---- |
| L-01 | E2E 预定义更新确认增量用例 | 待后续评估 | 实现期评估：本特性以单元 26 + 接口 4 + 组件呈现靶覆盖；e2e 增量沿用 AXY-65 L-02 口径暂缓，另开任务 | 后续另开任务 |
| L-02 | `listPresetRegistryAgentIds` 与 `listPresetRegistryEntries` 并存 | 已处置 | 实现期确认：GET/PATCH 统一走 `listPresetRegistryEntries`；既有 `listPresetRegistryAgentIds` 保留兼容（其单测契约不变），无生产路径调用 | 保留兼容 |

## 5. 收束记录

| 项目 | 结论 |
| ---- | ---- |
| 计划完成度 | T-01~T-05 全部完成，30 例设计红靶全部转绿；另补 `queries.test.ts` 2 例 |
| 收口验证 | `bash scripts/pre-close-check.sh`：全绿（3/4，mutation 跳过：无已提交 `src/feature` 变更）；新增靶单测 30 + 接口 4 全绿；`admin-agents.test.ts` 6 例回归全绿；`preset-agent` 单测 37 例全绿；`store.test.ts` + `AdminAgentsClient.test.tsx` 85 例全绿；窄域 Stryker：domain 71.62、queries 86.36、dialog 86.36、detail 92.73（单文件 ≥70） |
| 设计回流 / 遗留 | 无结构性回流；L-01 E2E 增量暂缓、L-02 保留兼容，见第 4 节 |
| 收束日期 | 2026-12-23 |