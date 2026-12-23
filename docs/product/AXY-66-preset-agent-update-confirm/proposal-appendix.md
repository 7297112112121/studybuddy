---
title: "Proposal 附录: AXY-66 系统预定义 agent 更新确认覆盖"
description: "系统预定义配置与已添加实例不一致时显示更新标识，经确认弹窗以系统配置覆盖当前配置"
version: 1.0
status: approved
related:
  - ./proposal
normative_language: zh-CN
---

# Proposal 附录: AXY-66 系统预定义 agent 更新确认覆盖

> 理由附录：承载事实、建模与展开，与主文同版本演进。story.md 为唯一故事真源，故事复述、角色价值与 AC 原文一律引用不复制。

## 1. 假设与待澄清问题

| # | 内容 | 状态 |
| - | ---- | ---- |
| A-1(假设) | 更新标识与按钮呈现于管理端 agent 配置界面（实例配置表单区域），列表项不新增标识；确认弹窗沿用既有确认弹窗交互形态 | 已确认（2026-12-23） |
| A-2(假设) | 判定与覆盖基于当前定义文件实时比对，不存储版本号或添加时刻快照 | 已确认（2026-12-23） |
| A-3(假设) | 覆盖范围以定义文件当前显式提供字段为准（当前结构为 name、systemPrompt?、chatConfig?；description 仅用于预定义清单展示，不入实例不覆盖）；定义结构若扩展字段，覆盖范围随提供字段扩展 | 已确认（2026-12-23） |
| A-4(假设) | 定义文件省略 systemPrompt/chatConfig 时，该字段既不参与比对也不被覆盖（C-1 推论） | 已确认（2026-12-23） |
| C-1(待澄清) | 定义文件可选字段省略时「系统预定义配置与实例当前配置不一致」如何判定 | 已裁定（2026-12-23，提出者）：仅比对定义显式提供字段 |
| C-2(待澄清) | 已添加但尚未绑定模型的预定义实例，确认覆盖后保存如何处理 | 已裁定（2026-12-23，提出者）：沿用既有保存门拦截 |

## 2. 现状与差距

### 2.1 功能匹配矩阵

| # | story 中的能力 | 现状 | 证据(模块/文件/文档) | 差距说明 |
| - | -------------- | ---- | ---------------------- | -------- |
| 1 | 不一致时配置界面显示更新标识与按钮 | 未实现 | 管理端配置表单仅预定义徽标：`src/feature/admin/presentation/components/AgentBasicFields.tsx`、`AgentConfigForm.tsx`、`AgentManagerDetailSection.tsx`；`src/feature/preset-agent/**` 仅登记与清单读，无比对逻辑 | 缺少定义×实例配置比对与标识/按钮呈现 |
| 2 | 配置一致时不显示更新标识与按钮 | 未实现 | 同上 | 无判定即无隐藏态 |
| 3 | 点击按钮弹确认弹窗 | 未实现 | 既有确认弹窗形态：`src/feature/admin/presentation/components/AgentDeleteConfirmDialog.tsx`、`AgentDangerousConfirmDialog.tsx` | 缺少更新确认弹窗与触发入口 |
| 4 | 确认弹窗取消保持配置不变 | 未实现 | 既有弹窗取消语义（`AgentDangerousConfirmDialog.tsx`） | 缺少更新确认弹窗取消路径 |
| 5 | 确定覆盖并保存、刷新保持、标识消失、模型绑定不变 | 部分实现（底层保存链已具备） | AXY-65 已放开预定义实例整表单更新：`src/app/api/admin/agents/[id]/route.ts` PATCH；定义读取：`src/feature/preset-agent/domain/preset-registry.ts` parsePresetRegistry；来源登记：`preset_agent_registry`（`src/feature/preset-agent/infrastructure/db/preset-agent-schema.ts`）映射 presetId↔agentId | 缺少「按定义覆盖」编排（取当前定义、保留绑定/记忆/工具/发布、保存后刷新判定） |
| 6 | 预定义条目移除后实例照常可用、无标识无报错 | 部分实现 | 实例本体快照于框架存储独立于定义（`src/feature/preset-agent/application/usecases/service.ts` addPresetInstance）；清单合并按定义文件驱动（`queries.ts` listPresetAgents） | 需在判定与呈现侧显式容错（定义缺失不显示标识、不报错） |

### 2.2 相关模块与依赖

- 定义文件与校验：`src/config/preset-agents/index.ts`；`presetAgentDefinitionSchema`（`src/feature/preset-agent/validation.ts`）；`parsePresetRegistry`（`src/feature/preset-agent/domain/preset-registry.ts`）。
- 来源登记：`preset_agent_registry`（`src/feature/preset-agent/infrastructure/db/preset-agent-schema.ts`）；读用例 `listPresetAgents`/`listPresetRegistryAgentIds`（`queries.ts`）；添加/换绑/删除（`service.ts`）。
- 管理端清单与更新：`GET /api/admin/agents` 合并模型绑定/发布/`isPreset`/记忆开关（`src/app/api/admin/agents/route.ts`）；`PATCH /api/admin/agents/[id]` 更新框架 agent 与绑定/记忆并合并回执（`src/app/api/admin/agents/[id]/route.ts`，AXY-65）。
- 框架 agent 读写：`adminListAgents`/`adminUpdateAgent`/`adminCreateAgent`（`src/share/ai/agent-client.ts`，agent-service 内网 `/agent/`）。
- 前端：配置界面 `AgentManagerDetailSection.tsx`、`AgentConfigForm.tsx`、`AgentBasicFields.tsx`；保存编排 `src/feature/admin/presentation/store/agent-slice.ts`（saveDraft）；预定义清单 `src/feature/preset-agent/presentation/store.ts`、`PresetConfigItem.tsx`。

### 2.3 历史决策与质量基线

- AXY-50 D-01/D-02：定义清单不落库、添加即快照不随文件更新同步；本故事引入显式确认覆盖（story 裁决），不改变快照语义。
- AXY-65 D-01~D-05：预定义实例整表单更新已放开并复用普通 agent 更新链；明确不引入版本字段（留待 AXY-66）；PATCH 审计为 pino `logger.info` 记 agentId/operatorId/changedFields，自动化断言待补强（handoff L-03）。
- AXY-66 story 裁决记录：判定口径为配置不一致（不区分来源）；每次点击均弹确认；不处理预定义条目移除；覆盖仅限系统预定义提供项、模型绑定保持不变。
- 质量基线（`.agents/rules/单元测试纪律.md`）：分支覆盖率 ≥60%（CI PR 为变更 src 文件增量分母）；变异杀死率 ≥70%（Stryker break，CI 增量）；有效性口径以 mutation kill set 为准，新测试须 `unique_kills > 0`。
- 历史事故/技术债：AXY-65 handoff 挂账 L-03（PATCH 审计日志自动化断言待补强）；pre-pr-check.sh 未向 Stryker 传 `--mutate` 的工具链缺陷（AXY-65 handoff，与本期验收不直接相关）。

## 3. 术语与数据字典

| 项 | 所属 | 含义/类型 | 约束 | 隐私级别 | 保留策略 |
| -- | ---- | --------- | ---- | -------- | -------- |
| 系统预定义配置 | 系统预定义条目 | 定义文件条目内容：presetId、name、description、systemPrompt?、chatConfig? | 定义文件随部署自带，经既有 schema 校验 | 内部 | 随仓库部署文件 |
| 预定义实例 | 预定义实例 | 管理员属主的框架 agent 记录及其绑定/发布/记忆状态 | 通过来源登记与 presetId 关联 | 内部 | 随框架存储 |
| 来源登记 | 预定义来源登记 | preset_agent_registry 行：presetId、userId、agentId | presetId+userId 唯一，agentId 唯一 | 内部 | 随实例删除清理 |
| 更新标识 | 界面 | 「系统定义有更新」标识与「更新为系统预定义配置」按钮 | 仅不一致状态呈现 | 内部 | 不落库（派生） |
| 覆盖 | 预定义实例 | 以定义显式提供字段替换实例当前配置 | 需确认弹窗确定；模型绑定等不变 | 内部 | 配置正文不入日志 |

> 本期无新增/变更存储字段；参与比对与覆盖的字段名、系统提示词、对话配置均复用既有字段，不新增数据字典条目。

## 4. 业务建模

### 4.1 业务实体与聚合

| 实体 | 聚合根 | 唯一标识 | 关键属性 | 归属聚合 |
| ---- | ------ | -------- | -------- | -------- |
| 系统预定义条目 | 是 | presetId | name、description、systemPrompt?、chatConfig? | 系统预定义清单（只读文件） |
| 预定义实例 | 是 | agentId | name、systemPrompt、chatConfig、modelConfigId、memoryEnabled、published、工具集 | 预定义实例聚合 |
| 预定义来源登记 | 否 | presetId+userId（唯一索引） | presetId、userId、agentId | 预定义实例聚合 |

- 系统预定义条目 – 预定义来源登记：1:0..1（每管理员每 presetId 至多一条）/ 跨聚合，登记仅存 presetId 引用（只读定义文件读取）。
- 预定义来源登记 – 预定义实例：1:1（agentId）/ 同聚合，覆盖配置更新只写实例，不写登记表。
- 无跨实体其他关系。

### 4.2 状态机

| 状态 | 含义 | 进入条件 | 允许的转换 | 触发事件 |
| ---- | ---- | -------- | ---------- | -------- |
| 一致（无标识） | 定义显式提供字段与实例当前配置全部相等 | 判定读取时全部相等；或覆盖保存成功 | → 不一致（定义更新或管理员保存为不同配置） | EV-02 判定刷新（定义文件部署/配置变更） |
| 不一致（显示标识与按钮） | 存在定义显式提供字段与实例当前配置不等 | 判定读取时存在差异 | → 一致（覆盖保存成功）；→ 定义缺失（定义条目移除/失配） | EV-01 覆盖已确认；EV-02 判定刷新 |
| 定义缺失（无标识、照常可用） | 来源登记存在但定义文件无有效条目 | 定义文件无该 presetId 或条目校验失配被剔除 | → 一致/不一致（定义条目恢复且判定刷新） | EV-02 判定刷新 |

#### 状态不变量与转换规则

- 不变量：一致状态不得显示标识与按钮（BR-02）；不一致状态必须显示两者（BR-01）；定义缺失状态不得显示标识/按钮且实例可正常操作、无报错（BR-03）；覆盖保存成功前实例配置保持原值（BR-06/BR-07）。
- 非法转换：确认弹窗取消不得触发配置变更；未确认弹窗不得进入覆盖；覆盖失败不得视为已转换为一致；定义缺失不得直接呈现为不一致。

### 4.3 业务规则与不变量

| 规则 | 校验时机 | 违反时 |
| ---- | -------- | ------ |
| BR-01 更新判定：仅比对定义显式提供字段（当前为 name/systemPrompt/chatConfig），全部相等为一致，任一不等为不一致 | 入口校验（判定读取时） | 判定为不一致：显示「系统定义有更新」标识与「更新为系统预定义配置」按钮 |
| BR-02 一致状态不得显示更新标识与按钮 | 事件处理中（呈现判定） | 不呈现标识与按钮 |
| BR-03 定义缺失（登记存在但定义无该 presetId 或条目失配）时不做判定，不显示标识与按钮，实例照常可用，不报错 | 入口校验（判定读取时） | 按定义缺失呈现，无错误提示 |
| BR-04 每次点击「更新为系统预定义配置」均须弹确认弹窗（文案「更新为系统预定义配置将覆盖你的配置且无法恢复，确定吗？」，含确定/取消）；取消关闭弹窗且实例配置不变 | 状态转换前 | 取消保持配置与标识；确定进入覆盖 |
| BR-05 确认覆盖仅替换定义显式提供字段；模型绑定、长期记忆开关、工具集、发布状态保持不变 | 状态转换前（覆盖提交范围） | 范围外字段覆盖后仍为原值 |
| BR-06 覆盖保存须经既有配置校验（名称/提示词/对话配置界限与交叉约束、模型绑定必选——含未绑定模型实例被拦截）；未通过拒绝并保持实例原值 | 入口校验（提交时） | 拒绝保存并提示既有字段错误，配置与标识保持 |
| BR-07 覆盖保存成功（含下游框架更新）后实例配置等于当前定义，标识与按钮消失且刷新保持；失败不得部分写入 | 事件处理中 | 失败保持原值并提示失败；成功回执刷新呈现为一致 |

### 4.4 角色权限矩阵

| 操作 | 管理员（实例属主） | 其他管理员（只读） | 学生 |
| ---- | ------------------ | ------------------ | ---- |
| 查看更新标识与按钮 | 允许 | 拒绝 | 拒绝 |
| 点击「更新为系统预定义配置」并确认覆盖 | 允许 | 拒绝 | 拒绝 |
| 取消确认弹窗 | 允许 | 拒绝 | 拒绝 |

### 4.5 领域事件表

| 事件 | 载荷 | 生产者→消费者 | 幂等/重试 | 审计 |
| ---- | ---- | ------------- | --------- | ---- |
| EV-01 预定义配置已覆盖 | presetId、agentId、operatorId、overwrittenFieldKeys | 管理端配置界面→审计日志（仅审计） | 同一当前定义重复覆盖结果相同（幂等）；不自动重试，失败由管理员重试 | 是：pino 结构化日志记标识与字段键，不记配置正文 |
| EV-02 更新判定已计算 | presetId、agentId、判定结果（一致/不一致/定义缺失） | 管理端配置读取/配置界面→配置界面呈现 | 纯计算无状态，可重复计算；读取失败按既有加载失败处理 | 否 |

### 4.6 外部依赖与数据所有权

| 外部系统/模块 | 依赖内容 | 数据所有权 | 契约形式 |
| ------------- | -------- | ---------- | -------- |
| agent-service（框架 agent 存储） | 读实例当前配置、写覆盖后配置 | 实例配置归框架存储（agent-service） | 内网 HTTP `/agent/`（既有） |
| 系统预定义定义文件 | 读定义内容 | 归 Next 业务侧仓库 | 仓库静态配置导出（既有） |

## 5. 方案与技术可行性

### 5.1 实现路径

- 定义读取复用 `parsePresetRegistry`（定义文件 + 既有 zod 校验）；实例配置读取与来源身份复用 `GET /api/admin/agents` 清单合并与来源登记映射。
- 新增纯计算判定逻辑：仅纳入定义显式提供字段（C-1）。
- 呈现与确认复用管理端配置界面与既有确认弹窗形态，固定文案走 i18n。
- 覆盖保存复用 AXY-65 整表单更新链（`PATCH /api/admin/agents/[id]`），以定义提供字段加实例当前绑定原样提交，保留范围外状态；保存成功后刷新判定呈现。
- 不新增依赖、不改 schema、无迁移，不新增 ADR（沿用 ADR-0029/0033/0035）。

### 5.3 技术风险与缓解

| 风险 ID | 风险 | 影响 | 缓解 |
| ------- | ---- | ---- | ---- |
| TR-01 | 省略字段比对口径实现偏差（C-1） | 误显示/漏显示更新标识 | 比对纯函数单测覆盖提供/省略两态；接口用例覆盖 |
| TR-02 | 覆盖复用整表单链路时连带改动范围外状态 | 违反 AC-5 保留项 | 覆盖提交保留原绑定，接口断言范围外字段不变；E2E 走查刷新一致 |
| TR-03 | 定义条目移除/失配引发判定异常 | 违反 AC-6 | BR-03 显式容错分支；单测/接口覆盖定义缺失 |
| TR-04 | 未绑定模型实例覆盖被保存门拦截 | 确认后保存失败 | BR-06 按既有校验提示，保留原配置与标识；接口覆盖 |

## 6. 质量指标

### 6.1 安全

| 项 | 基线 | 目标 | 验证方式 |
| -- | ---- | ---- | -------- |
| 注入防护 | 既有 `adminAgentUpdateSchema` zod 界限与框架校验 | 覆盖继续走同一校验层，无新增输入面；弹窗文案为固定 i18n 静文案 | 接口测试/代码评审 |
| 越权控制 | 管理端写操作走 `withAdminApiContract` 与框架 `editable` 属主口径 | 非管理员/非属主不可触发覆盖；覆盖仅属主管理员可用 | 接口测试/权限矩阵核对 |
| 审计日志 | AXY-65 PATCH 以 pino `logger.info` 记 agentId/operatorId/changedFields，自动化断言待补强（L-03） | 覆盖成功留痕含 presetId/agentId/operatorId/overwrittenFieldKeys，不记配置正文 | 日志评审/接口测试（承接 L-03 后续自动化断言补强） |

### 6.2 性能与四维合一

| 维度 | 项 | 基线 | 目标 | 验证方式 |
| ---- | -- | ---- | ---- | -------- |
| 性能 | 配置界面读取与更新判定 | 既有管理面板清单加载 | 不新增逐实例框架查询往返，判定随既有清单读取链合并完成 | 接口测试/走查 |
| 可靠性 | 覆盖保存失败 | 既有保存链失败返回错误并保持草稿 | 失败不部分写入，实例保持原值与标识 | 接口测试 |
| 可用性 | 定义缺失/失配 | 清单读校验失配剔除不阻断 | 实例照常可用、无标识、无报错 | 单元/接口 |
| 兼容性 | 普通 agent 与既有预定义编辑 | 既有单测/接口/E2E 全绿 | 行为无回归 | CI 回归 |
| 可观测性 | 覆盖审计留痕 | pino `logger.info` 留痕（同 AXY-65） | 覆盖成功可查结构化日志 | 日志评审/测试 |
| 合规 | 外部提供方 | 不适用：无新增对外通道、无新增个人数据或外部披露面 | 不适用 | 不适用 |