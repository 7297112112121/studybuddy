---
title: "设计决策记录: AXY-65 系统预定义 agent 配置可修改"
description: "解除预定义实例只读限制，复用普通 agent 整表单更新链并保持来源身份"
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

# 设计决策记录: AXY-65 系统预定义 agent 配置可修改

> 定位：代码即设计——契约、测试、骨架是设计本体。本文件只记「当初为什么这样设计」：当时的约束、考虑与否决过的备选、当时未考虑到的盲区、确认记录；不描述代码可读出的结构与规格，不复述 story / AC / proposal（引用编号与 D-xx）。回溯排查按 C-xx / D-xx / B-xx 取用。status：draft（设计中）/ confirmed（设计收尾确认）；设计后修订只追加第 6 节并更新 last_updated。

## 1. 设计约束（设计当时）

| # | 约束 | 类别 | 来源 | 失效条件 |
| - | ---- | ---- | ---- | -------- |
| C-01 | 预定义「添加即快照」语义不变，定义文件变更不回写实例 | 业务规则 | proposal A-3 / AXY-50 | AXY-66 引入更新覆盖 |
| C-02 | 来源登记表只由添加与删除维护，配置更新不写登记表 | 业务规则 | proposal 4.1 / BR-03 | 登记职责变更 |
| C-03 | 学生侧按最新保存配置执行，复用既有发布链 | 存量兼容 | proposal A-2 / AXY-62 | 生效时机规则变更 |
| C-04 | 管理端写操作统一经管理员契约变体鉴权与统一信封 | 安全 | 既有实现 `withAdminApiContract` | 契约层改造 |
| C-05 | 无 schema 变更、无新增依赖、无迁移 | 环境 | proposal 1.2 / 5.1 | 需持久化新字段 |
| C-06 | 普通 agent 配置语义、校验界限与模型换绑端点契约不变 | 存量兼容 | proposal 1.4 / TR-02 | 普通 agent 口径变更 |

## 2. 数据流向决策

| 决策 ID | 路径与处置（复用 / 小改 / 大改 / 新建） | 理由 | 依据约束 | 否决的备选与原因 | 落点 |
| ------- | ---------------------------------------- | ---- | -------- | ---------------- | ---- |
| D-01 | 管理面板保存 → `PATCH /api/admin/agents/[id]` → 更新框架 agent + 绑定 + 记忆开关；小改：移除预定义早退 409，回执合并 `isPreset`/`modelConfigId`/`published`/`memoryEnabled` | 复用普通 agent 整表单链路（proposal D-05），回执保留来源身份与绑定状态以支撑 AC-4 与草稿写回 | C-02、C-03、C-04 | 新建预定义专用更新端点：双轨与权限面扩大；只放行白名单字段：仍违背 AC-1 全部配置 | `src/app/api/admin/agents/[id]/route.ts` PATCH；`tests/endpoint/preset-agents.test.ts`、`tests/endpoint/admin-agent-memory.test.ts` |
| D-02 | `GET /api/admin/agents` 列表合并：小改，去掉预定义实例 `memoryEnabled` 强制 false，回合持久值 | 长期记忆开关纳入可编辑范围（D-04），读取须与保存一致（TR-01） | C-01、C-06 | 保留强制 false：保存后列表显示与持久值不一致 | `src/app/api/admin/agents/route.ts` GET；`tests/endpoint/admin-agent-memory.test.ts` |
| D-03 | 管理面板保存编排：小改，`saveDraft` 预定义实例与普通实例同走整表单 PATCH + 工具集 PUT，不再调模型换绑端点 | 单一保存通道避免双轨口径漂移（TR-02）；回执整体写回保留 `isPreset` | C-03、C-06 | 保留预定义只走 `PUT model-binding` 分支：其余字段无法落库 | `src/feature/admin/presentation/store/agent-slice.ts`；`tests/unit/feature/admin/presentation/store.test.ts` |
| D-04 | PATCH 成功后的审计留痕：复用 pino 结构化日志 `logger.info`，仅记 agentId、操作者与修改字段键，不记配置正文 | 落实 EV-01 审计口径，避免提示词正文入日志 | C-04 | 不记日志：不满足 EV-01；记整表单：泄露内部配置 | `src/app/api/admin/agents/[id]/route.ts` PATCH |

失败传播终点：参数校验失败 → 契约层 400 + `fieldErrors`，草稿保留原值；权限拒绝 → 401/403；目标不存在 → `AGENT_MISSING`；下游依赖异常（框架更新/绑定写失败）→ 错误透传，store 置 `saveError` 且清单与草稿不写回。

## 3. 模块划分决策

| 决策 ID | 模块与处置（复用 / 小改 / 大改 / 新建） | 理由 | 依据约束 | 否决的备选与原因 | 落点 |
| ------- | ---------------------------------------- | ---- | -------- | ---------------- | ---- |
| D-05 | 管理端配置表单：小改，移除 `presetLock` 传参与只读提示，保留预定义徽标 | 解锁全部字段且保留分组/来源可见性（AC-1/AC-4） | C-06 | 仅隐藏只读提示而保留 locked 状态：字段仍不可改 | `AgentConfigForm.tsx`、`AgentBasicFields.tsx`、`AgentInviteConfigFields.tsx`、`AgentTuningNumberFields.tsx`、`AgentTuningContextFields.tsx`；`AgentConfigForm.test.tsx` |
| D-06 | 预定义只读防御臂退役：删除 `isPresetInstance` 及其单测、`PRESET_IMMUTABLE` 错误码与只读提示文案键 | 不再有只读拒绝路径，避免死代码与误导文案 | C-02 | 保留死代码：knip/lint 报未用导出且留下误导契约 | `src/feature/preset-agent/application/usecases/queries.ts`、`src/feature/preset-agent/error.ts`、`src/share/locales/zh-CN/admin.json`、`tests/unit/feature/preset-agent/application/usecases/queries.test.ts` |
| D-07 | 来源登记、定义文件、发布状态与记忆持久层：复用，不改 | 配置更新不触碰来源身份与发布机制 | C-02、C-03、C-05 | 更新时改写登记或引入版本字段：越出本故事范围（AXY-66 承接） | `src/feature/preset-agent/**`（登记与清单合并保持） |

契约与数据模型变更摘要：无表/索引/DTO 形状变更，无迁移；PATCH 回执补充 `isPreset`/`modelConfigId`/`published`/`memoryEnabled` 合并；前端表单 Props 移除 `presetLock`；删除 `PRESET_ERROR.PRESET_IMMUTABLE` 与 `isPresetInstance` 导出。

## 4. 当时未考虑到的与待确认项

| # | 类别 | 内容 | 当时原因 | 后续处置 |
| - | ---- | ---- | -------- | -------- |
| B-01 | 未考虑到 | 既有单测 `queries.test.ts` 直接覆盖 `isPresetInstance`，随函数退役需删除对应用例 | 设计时按最小清理处理，未先盘点该测试 | 实现期随 T-05 同步删除并保持目标套件绿 |
| B-02 | 待确认 | 当前 PATCH 无审计日志，EV-01 口径需新增 `logger.info`，但接口红靶未断言日志 | 现有测试基建未 mock pino，先按「日志评审」验证 | 实现期补日志并评审；如需自动化断言再补 |
| B-03 | 待确认 | 真实端到端（E2E）预定义编辑流程是否补用例未在设计期定 | 既有 E2E 覆盖普通 agent 保存链，本故事优先接口与单测 | 实现期评估增量 E2E 成本后在 plan 执行记录登记 |

> 如实登记当时状态，不事后美化；没有则写「无」。

## 5. 确认记录

| 步骤 | 确认项（大改 / 新建） | 确认人 | 日期 | 结论 | 备注 |
| ---- | --------------------- | ------ | ---- | ---- | ---- |
| 步骤 1 | 无（全部复用 / 小改，无暂停门） | — | 2026-12-23 | — | 数据流向 D-01~D-04 |
| 步骤 2 | 无（全部复用 / 小改，无暂停门） | — | 2026-12-23 | — | 模块划分 D-05~D-07 |

## 6. 后续修订

| 日期 | 修订内容 | 原因 | 关联 |
| ---- | -------- | ---- | ---- |
| — | — | — | — |
