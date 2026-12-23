---
title: "实施计划与执行记录: AXY-65 系统预定义 agent 配置可修改"
description: "解除预定义实例只读限制的实现任务池与场景映射"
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

# 实施计划与执行记录: AXY-65 系统预定义 agent 配置可修改

> 定位：记录任务池、波次编排依据与执行过程——为什么这样排、据什么判并行或串行、执行中偏离了什么及原因。任务、契约与测试定义不复制，指针指向 design.md D-xx 与代码路径。status：draft（实现计划初稿）→ approved（计划批准门通过）→ done（收束）。

## 1. 任务池（场景与契约 / 测试映射）

| 任务 | 目标（让哪个测试靶由红变绿） | 场景 | 落点 | 测试靶 |
| ---- | ---------------------------- | ---- | ---- | ------ |
| T-01 | 预定义实例 PATCH 整表单放行，回执合并 `isPreset`/`modelConfigId`/`published`/`memoryEnabled`，登记行不变；成功路径记审计日志（D-01、D-04） | S-01、S-09 | `src/app/api/admin/agents/[id]/route.ts` PATCH | `tests/endpoint/preset-agents.test.ts` |
| T-02 | PATCH 预定义实例记忆开关落库并回传；GET 列表预定义实例记忆开关回合持久值（D-01、D-02） | S-08 | `src/app/api/admin/agents/[id]/route.ts`、`src/app/api/admin/agents/route.ts` GET | `tests/endpoint/admin-agent-memory.test.ts` |
| T-03 | store `saveDraft` 预定义实例与普通实例同走整表单 PATCH + PUT tools，不调 model-binding；失败置 `saveError` 且清单不写回（D-03） | S-01、S-10、S-06 | `src/feature/admin/presentation/store/agent-slice.ts` | `tests/unit/feature/admin/presentation/store.test.ts` |
| T-04 | 配置表单移除 `presetLock` 传参与只读提示，预定义徽标保留，全部字段可编辑（D-05） | S-09 | `AgentConfigForm.tsx`、`AgentBasicFields.tsx`、`AgentInviteConfigFields.tsx`、`AgentTuningNumberFields.tsx`、`AgentTuningContextFields.tsx`、`src/share/locales/zh-CN/admin.json` | `tests/unit/feature/admin/presentation/components/AgentConfigForm.test.tsx` |
| T-05 | 退役预定义只读防御臂：删 `isPresetInstance`、`PRESET_IMMUTABLE`、只读提示文案键及对应单测（D-06） | 回归保持 | `src/feature/preset-agent/application/usecases/queries.ts`、`src/feature/preset-agent/error.ts`、`tests/unit/feature/preset-agent/application/usecases/queries.test.ts` | 无新增红靶；目标套件保持绿 |

场景表:

| 场景 | 名称 | 流类型 | 分叉节点 | 操作与预期 | 对应测试 |
| ---- | ---- | ------ | -------- | ---------- | -------- |
| S-01 | 预定义实例整表单保存成功 | 基本流 | — | 编辑名称/提示词/对话配置/工具/模型绑定/记忆开关 → 保存 → PATCH 200 + PUT tools 200 → 回执保留 isPreset、modelConfigId、published、memoryEnabled，库内更新 | preset-agents PATCH 放行用例；store 整表单分支用例 |
| S-02 | 非管理员写预定义实例 | 备选流（权限·适用） | 入口鉴权 | 未登录/非管理员 PATCH → 401/403，数据不变 | 既有 `withAdminApiContract` 鉴权回归 |
| S-03 | 非法配置保存 | 备选流（参数校验·适用） | 入口校验 | 名称为空/超长、邀请描述缺失等 → 400 + fieldErrors，库内原值不变 | 既有 `adminAgentUpdateSchema` 与表单校验绿靶回归 |
| S-04 | 放弃未保存改动 | 备选流（业务状态约束·适用） | 草稿→已保存（放弃） | 修改后放弃/离开 → 重新打开显示上次保存值 | 既有草稿 discard 绿靶回归 |
| S-05 | 已发布预定义实例修改后学生侧执行 | 备选流（业务状态约束·适用） | 发布后读配置 | 保存成功并发布 → 学生对话按新配置执行 | 既有 AXY-62 发布/对话链回归 |
| S-06 | 保存下游失败 | 异常流（下游依赖异常·适用） | PATCH 写框架失败 | 框架更新返回失败 → 错误透传，`saveError` 置位，清单与草稿不写回 | store 失败用例；既有错误传播回归 |
| S-07 | 目标实例不存在 | 异常流（目标数据不存在·适用） | 入口查目标 | PATCH 不存在 agentId → `AGENT_MISSING`，不写绑定 | 既有 PATCH 缺失码绿靶回归 |
| S-08 | 长期记忆开关读写 | 备选流（业务状态约束·适用） | 记忆开关合并/保存 | 开启预定义记忆开关 → PATCH 200 memoryEnabled true 且落库；GET 列表回显持久值 | admin-agent-memory 两用例 |
| S-09 | 预定义表单解锁与回执身份保持 | 备选流（参数校验·适用） | 配置界面渲染/保存回读 | 名称/提示词等字段 enabled、只读提示不出现、预定义徽标保留；PATCH 回执 `isPreset` 为真且登记行仍 1 条 | AgentConfigForm 两用例；preset-agents PATCH 用例 |
| S-10 | 预定义保存不调模型换绑端点 | 备选流（业务状态约束·适用） | store 保存分支选择 | saveDraft → 仅 PATCH + PUT tools，无 model-binding 调用 | store 整表单分支用例 |
| — | 唯一冲突 | 不适用 | — | 配置更新不改唯一键（presetId+userId / agentId） | — |
| — | 并发 | 不适用 | — | 整表单最后一次保存覆盖（EV-01 幂等键 agentId），不新增乐观锁 | — |
| — | 重复提交 | 不适用 | — | 整表单覆盖无新增副作用，重复提交等价最后一次保存 | — |

覆盖度复核：S-01~S-10 逐行有对应红靶或既有回归；新增/更新红靶（接口 2、单元 4）均对应 S-01/S-08/S-09/S-10，无孤儿场景/孤儿测试。

## 2. 波次编排

| 波次 | 任务 | 目标 | 落点 | 测试靶 | 执行方式 |
| ---- | ---- | ---- | ---- | ------ | -------- |
| W1 | T-01 | 预定义实例 PATCH 整表单放行，回执合并，登记行不变，审计日志 | `src/app/api/admin/agents/[id]/route.ts` PATCH | `tests/endpoint/preset-agents.test.ts` | 主会话 |
| W1 | T-02 | PATCH 预定义记忆开关落库；GET 列表预定义记忆开关回持久值 | `src/app/api/admin/agents/[id]/route.ts`、`src/app/api/admin/agents/route.ts` GET | `tests/endpoint/admin-agent-memory.test.ts` | 主会话 |
| W2 | T-03 | store 预定义走整表单 PATCH + PUT tools，不调 model-binding，失败不写回 | `src/feature/admin/presentation/store/agent-slice.ts` | `tests/unit/feature/admin/presentation/store.test.ts` | 主会话 |
| W2 | T-04 | 表单去 `presetLock` 与只读提示，保留预定义徽标 | `AgentConfigForm.tsx` 及子字段组件、`admin.json` | `tests/unit/feature/admin/presentation/components/AgentConfigForm.test.tsx` | 主会话 |
| W2 | T-05 | 退役 `isPresetInstance`、`PRESET_IMMUTABLE`、只读文案键及对应单测 | `src/feature/preset-agent/application/usecases/queries.ts`、`error.ts`、`queries.test.ts` | 无新增红靶；目标套件保持绿 | 主会话 |

波次图：W1（T-01 → T-02，共享 PATCH 路由串行） → W2（T-03、T-04、T-05，落点互不重叠，主会话顺序执行）

编排依据：T-01 与 T-02 共享 `PATCH /api/admin/agents/[id]` 同一路由文件，归同波串行避免编辑冲突；T-03 的保存契约依赖 T-01 回执形状，故排 W1 之后；T-03/T-04/T-05 落点互不重叠且无接口依赖，放同波，由主会话顺序执行以保持验证收敛与上下文连贯。

### 2.1 计划批准记录

| 版本 | 批准人 | 日期 | 结论 | 修订说明 |
| ---- | ------ | ---- | ---- | -------- |
| 1.0 | 海渝 | 2026-12-23 | 批准 | 按 W1→W2 编排执行 |

## 3. 执行记录

> 只登记偏离计划或触碰设计的动作（设计小修正经确认、设计缺陷回流、波次重排、测试判废）；计划内执行不逐条登记。

| 日期 | 波次 / 任务 | 事件 | 内容与原因 | 关联 |
| ---- | ----------- | ---- | ---------- | ---- |
| — | — | — | — | — |

## 4. 遗留项

| # | 遗留项 | 类别 | 原因 | 去向 |
| - | ------ | ---- | ---- | ---- |
| L-01 | 系统定义不一致时的更新提示与覆盖确认 | 待后续故事 | 归属 AXY-66（依赖本故事） | AXY-66 |
| L-02 | E2E 预定义编辑流程增量用例 | 待后续评估 | 设计期 B-03，先以接口/单测覆盖 | 实现期评估或 AXY-66 一并补 |
| L-03 | 审计日志自动化断言 | 主动搁置 | 设计期 B-02，先按日志评审验证 | 如需再补 |

## 5. 收束记录

| 项目 | 结论 |
| ---- | ---- |
| 计划完成度 | T-01~T-05 全部完成（W1/W2 全绿） |
| 收口验证 | 目标单元 106 项、目标接口 41 项全绿；`pre-close-check.sh`：format:check/lint/type-check 通过，mutation 因未提交变更无 origin/master...HEAD diff 跳过；手动窄口径 Stryker 遇本地 TypeScript 7.1.2 兼容报错（`ts.parseConfigFileTextToJson is not a function`），待提交后按 CI 复跑 |
| 设计回流 / 遗留 | 见第 4 节（L-01 AXY-66、L-02 E2E 评估、L-03 日志自动化断言） |
| 收束日期 | 2026-12-23 |
