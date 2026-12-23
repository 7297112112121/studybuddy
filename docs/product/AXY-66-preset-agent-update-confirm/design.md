---
title: "设计决策记录: AXY-66 系统预定义 agent 更新确认覆盖"
description: "系统定义不一致时显示更新标识，经确认弹窗复用整表单更新链覆盖配置"
sidebar_position: 3
version: 0.1
status: draft
based_on_proposal: 1.0
created: 2026-12-23
last_updated: 2026-12-23
owners:
  - 海渝
related:
  - ./story
  - ./proposal
  - ../../dev/adr/0029-agentscope
  - ../../dev/adr/0033-store-centric-data-layer
  - ../../dev/adr/0035-pino-logging
normative_language: zh-CN
---

# 设计决策记录: AXY-66 系统预定义 agent 更新确认覆盖

> 定位：代码即设计——契约、测试、骨架是设计本体。本文件只记「当初为什么这样设计」：当时的约束、考虑与否决过的备选、当时未考虑到的盲区、确认记录；不描述代码可读出的结构与规格，不复述 story / AC / proposal（引用编号与 D-xx）。回溯排查按 C-xx / D-xx / B-xx 取用。

## 1. 设计约束（设计当时）

| # | 约束 | 类别 | 来源 | 失效条件 |
| - | ---- | ---- | ---- | -------- |
| C-01 | 定义文件省略的 systemPrompt/chatConfig 不参与比对也不被覆盖；只比对定义显式提供字段 | 业务规则 | proposal C-1/A-3/A-4 | 判定口径变更 |
| C-02 | 覆盖沿用既有整表单保存门（未绑模型被拦截），不新增旁路 | 业务规则 | proposal C-2/D-02/D-03 | 保存门改造 |
| C-03 | 覆盖不触碰模型绑定、记忆开关、工具集、发布状态与来源登记 | 业务规则 | proposal BR-05/BR-07、AXY-65 D-07 | 覆盖范围变更 |
| C-04 | 无 schema 变更、无新增依赖、无迁移；不新增端点 | 环境 | proposal 1.4/附录 5.1 | 需持久化新状态 |
| C-05 | 管理端写操作走管理员契约变体与属主 editable 口径 | 安全 | 既有 `withAdminApiContract`、框架 editable | 契约层/属主口径改造 |
| C-06 | 审计沿用 pino 结构化日志，记标识与字段键不记配置正文 | 安全 | proposal D-04、AXY-65 D-04 | 审计载体变更 |
| C-07 | 判定随清单读取合并下发，前端不持有定义正文比对规则 | 存量兼容 | 既有 isPreset/memoryEnabled 服务端合并模式 | 清单契约重构 |

## 2. 数据流向决策

| 决策 ID | 路径与处置（复用 / 小改 / 大改 / 新建） | 理由 | 依据约束 | 否决的备选与原因 | 落点 |
| ------- | ---------------------------------------- | ---- | -------- | ---------------- | ---- |
| D-01 | 配置界面读取：`GET /api/admin/agents` → 框架清单 + 来源登记映射（agentId→presetId）+ 定义条目 → 逐实例纯计算合并 `presetUpdateAvailable` 回显；小改 | 判定单一真源在服务端，复用既有清单读同一往返；定义缺失/一致回落 false（BR-03） | C-01、C-04、C-07 | 前端用预定义清单本地比对：管理端 store 不持定义正文、规则分散在两处；新增判定端点：多一次往返与端点面 | `src/app/api/admin/agents/route.ts` GET；`src/feature/preset-agent/application/usecases/queries.ts`、`src/feature/preset-agent/domain/preset-update.ts`；`src/feature/admin/validation.ts` |
| D-02 | 手动保存回执：`PATCH /api/admin/agents/[id]` 成功后按同一判定重算并合并 `presetUpdateAvailable`，审计日志补 `presetId`；小改 | 管理员手改配置后回执须与清单一致（否则标识误消失/误留）；EV-01 审计需 presetId | C-01、C-06、C-07 | 保存后前端重拉清单：额外往返且回执已承载合并；独立审计端点：无必要 | `src/app/api/admin/agents/[id]/route.ts` PATCH |
| D-03 | 确认覆盖写入：前端确认时取当前定义显式提供字段 + 实例当前绑定/记忆 → 既有 `PATCH /api/admin/agents/[id]` → 回执写回清单与草稿；复用（小改前端编排） | 沿用整表单保存门（C-02）与 AXY-65 更新链；未绑模型同被拦截，不新增通道 | C-02、C-03、C-04 | 新建 preset-overwrite 端点：须复刻保存门/校验与回执合并，双轨漂移 | `src/feature/admin/presentation/store/agent-slice.ts`；`src/feature/admin/requests.ts`（复用） |
| D-04 | 覆盖定义来源：确认时经既有 `GET /api/admin/preset-agents` 取当前定义条目（按 agentId 匹配登记后的 added 项），定义缺失则不报错并刷新清单；复用 | 端点已同源返回 name/systemPrompt?/chatConfig?；确认时拉取保证使用当前系统预定义配置 | C-01、C-04、C-07 | 清单响应内嵌定义正文：响应膨胀且管理端持有全量定义；新增定义读端点：重复 | `src/feature/preset-agent/requests.ts`（复用 `fetchPresetAgents`） |

失败传播终点：
- 参数/校验失败（未绑模型、界限不符）→ `PATCH` 契约返回 `INVALID_INPUT` + `fieldErrors`；前端覆盖弹窗呈现模型绑定提示或保存失败，实例配置与标识保持。
- 业务冲突（定义缺失/来源已变）→ 不报错静默、关闭弹窗并刷新清单（BR-03）；目标实例不存在 → 既有 `AGENT_MISSING` 归一失败提示。
- 下游依赖异常（框架更新/绑定失败）→ 错误透传，覆盖弹窗呈现失败条并保持打开，清单与草稿不写回。
- 权限拒绝 → 契约切面归一 401/403，跳登录或失败态；非属主/只读不呈现更新入口。

## 3. 模块划分决策

| 决策 ID | 模块与处置（复用 / 小改 / 大改 / 新建） | 理由 | 依据约束 | 否决的备选与原因 | 落点 |
| ------- | ---------------------------------------- | ---- | -------- | ---------------- | ---- |
| D-05 | 预定义域纯计算与读用例：小改，既有域内新增定义×实例比对纯函数与登记映射读（agentId→presetId 等）；既有 `listPresetRegistryAgentIds` 消费者保留兼容 | 判定规则内聚预定义域；服务端读合并共用 | C-01、C-07 | 规则放 admin 域：与预定义定义结构耦合跨域；前端计算：见 D-01 | `src/feature/preset-agent/domain/preset-update.ts`（新文件，既有域）、`src/feature/preset-agent/application/usecases/queries.ts` |
| D-06 | admin 配置 store `agent-slice`：小改，新增覆盖弹窗状态（打开/在途/失败类型）与 `requestPresetUpdate`/`confirmPresetUpdate`/`cancelPresetUpdate`；确认编排取定义→构建整表单载荷（定义提供字段 + 当前绑定/记忆）→调用既有更新请求→成功写回清单与草稿 | 状态与选中/草稿/保存同切片，避免跨切片写同一 agents/draft；复用 `fetchAdminUpdateAgent` | C-02、C-03 | 新建独立切片文件：与 agent-slice 共写同状态且增加装配面；直接复用 `saveDraft`：会持久化工具集且基于用户草稿，不符合覆盖范围 | `src/feature/admin/presentation/store/agent-slice.ts`、`types.ts` |
| D-07 | 配置界面更新提示条：小改，`AgentManagerDetailSection` 在选中项为属主预定义实例且 `presetUpdateAvailable` 为真时呈现「系统定义有更新」标识与「更新为系统预定义配置」按钮；props 经 `AgentManagerPanel.types` / `AgentManagerPanel` / `AdminAgentsClient` / `useAdminAgentsClient` 逐层贯通 | 复用既有面板 props 贯通模式与预定义徽标样式；不新增列表项呈现（A-1） | C-05、C-07 | 新建提示条组件：仅一处使用；列表项显示标识：proposal A-1 仅配置界面 | `src/feature/admin/presentation/components/AgentManagerDetailSection.tsx`、`AgentManagerPanel.tsx`、`AgentManagerPanel.types.ts`、`AdminAgentsClient.tsx`、`useAdminAgentsClient.ts` |
| D-08 | 覆盖确认弹窗：**新建**组件 `PresetUpdateConfirmDialog`（固定警示文案、确定/取消、在途禁点、失败条留弹窗；确认钮用普通 button 避开 AlertDialogAction 关窗吞错误） | 独立交互语义与失败态，复用 AlertDialog 基础件；与既有各确认弹窗同构 | C-02、C-05 | 复用 `AgentDangerousConfirmDialog`：无在途/错误条/确定文案；内联进 DetailSection：区段过载且不利测试 | `src/feature/admin/presentation/components/PresetUpdateConfirmDialog.tsx` |
| D-09 | i18n 与校验契约：小改，`adminAgentViewSchema` 增可选 `presetUpdateAvailable`；`admin.json` preset 节增更新标识/按钮/确认文案键 | 契约字段与文案键单点登记 | C-07 | 文案硬编码：违背 i18n 纪律 | `src/feature/admin/validation.ts`、`src/share/locales/zh-CN/admin.json` |

契约与数据模型变更摘要：
- 视图契约：`AdminAgentView` 新增可选字段 `presetUpdateAvailable?: boolean`（GET/PATCH 合并下发；非预定义、一致、定义缺失均为 false）。
- 函数签名：预定义域新增定义×实例一致性纯函数；读用例新增登记映射读（agentId+presetId）；admin store 新增覆盖弹窗状态与三个 action。
- 组件：新增 `PresetUpdateConfirmDialog`；既有面板/详情组件新增覆盖相关 props。
- 无表/索引/迁移/新端点/新依赖。

## 4. 当时未考虑到的与待确认项

| # | 类别 | 内容 | 当时原因 | 后续处置 |
| - | ---- | ---- | -------- | -------- |
| B-01 | 待确认 | 既有 `listPresetRegistryAgentIds` 与新增登记映射读是否合并为单一查询（调用方迁移面） | 设计期按保留兼容处理，未盘点全部测试桩 | 实现期按目标测试桩收敛；如需合并记第 6 节 |
| B-02 | 待确认 | E2E 增量用例是否补齐（AC-3/AC-5 提议含 E2E） | 设计期先以单元/接口靶覆盖，沿用 AXY-65 L-02 口径 | 实现期评估并登记 plan 遗留项 |

> 如实登记当时状态，不事后美化；没有则写「无」。

## 5. 确认记录

| 步骤 | 确认项（大改 / 新建） | 确认人 | 日期 | 结论 | 备注 |
| ---- | --------------------- | ------ | ---- | ---- | ---- |
| 步骤 1 | 无（全部复用 / 小改） | — | 2026-12-23 | — | 数据流向 D-01~D-04 |
| 步骤 2 | D-08 新建 `PresetUpdateConfirmDialog` 组件 | 海渝 | 2026-12-23 | 确认 | 模块划分其余均为复用/小改 |

## 6. 后续修订

| 日期 | 修订内容 | 原因 | 关联 |
| ---- | -------- | ---- | ---- |
| 2026-12-23 | 接口测试 GET 用例 `seedRegistryRow` 增可选 `userId`，`inconsistentId` 归属 `OTHER_ADMIN_ID`；断言不变 | 原夹具同用户插入两条 `helper-agent` 触发 `(preset_id, user_id)` 唯一约束，设计期夹具缺陷（实现期经开发者确认） | D-01、S-02 |
| 2026-12-23 | 实现期确认 B-01/B-02：GET/PATCH 统一用 `listPresetRegistryEntries`，既有 `listPresetRegistryAgentIds` 保留兼容；E2E 增量沿用暂缓口径另开任务 | 调用面收敛与测试经济（plan L-01/L-02） | D-05、B-01、B-02 |