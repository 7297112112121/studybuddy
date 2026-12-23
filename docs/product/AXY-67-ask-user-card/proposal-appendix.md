---
title: "Proposal 附录: AI 提问卡片"
description: "假设、现状差距、建模、可行性与质量属性的展开"
version: 1.0
status: approved
related:
  - ./proposal
normative_language: zh-CN
---

# Proposal 附录: AI 提问卡片

> 理由附录：承载事实、建模与展开，与主文同版本演进。story.md 为唯一故事真源，故事复述与 AC 原文引用不复制。

## 1. 假设与待澄清问题

| # | 内容 | 状态 |
| - | ---- | ---- |
| A-1 | 「其他」自由文本非空校验且上限 2000 字，沿用现有聊天消息上限 CHAT_TEXT_MAX | 已确认（2026-12-23） |
| A-2 | 单选下「其他」与普通选项互斥；多选可同时选择多个选项并填写「其他」 | 已确认（2026-12-23） |
| A-3 | 删除确认证据按本人会话与目标对象绑定并一次性核验，具体承载归 product_design | 已确认（2026-12-23） |
| C-1 | 待作答时用户发送新消息如何满足 AC-5 | 已回复：自动中断挂起回合（D-01，2026-12-23） |
| C-2 | 旧 confirm-requests 与删除确认卡片链路的下线范围 | 已回复：彻底移除三域旧链路（D-02，2026-12-23） |
| C-3 | 已转入稍后作答的删除确认再次作答如何处理 | 已回复：重新发起确认卡片（D-03，2026-12-23） |

## 2. 现状与差距

### 2.1 功能匹配矩阵

| # | story 中的能力 | 现状 | 证据(模块/文件/文档) | 差距说明 |
| - | -------------- | ---- | ---------------------- | -------- |
| 1 | AI 在对话中发问并呈现带选项的提问卡片（单题） | 未实现 | `agent-service/app.py` 未声明 `client_builtin_tools`；`src/share/ai/agent-events.ts` 未收录 `REQUIRE_EXTERNAL_EXECUTION`；`src/feature/chat/presentation/components/ChatMessageItem.tsx` 仅渲染三类旧删除确认卡片 | 框架内置 `AskUser` 与外部执行事件未接入 Next 与前端 |
| 2 | 多题、多选、「其他」自由输入 | 未实现 | `src/feature/chat/presentation/components/ChatDeleteConfirmCard.tsx` 仅固定确认/取消两按钮；框架 `AskUserParams` 支持 1–4 题、每题 2–4 选项、`multi_select` | 无通用卡片与多题/多选/其他 UI 及答案结构 |
| 3 | 待答问题刷新后保留并可作答 | 冲突 | 旧确认卡片「当轮有效、刷新失效」（`docs/product/AXY-35-calendar-ai-crud/proposal.md` D-12/BR-4；AXY-41 BR-6；AXY-39 BR-6）；`src/share/ai/agent-client.ts` `listSessionMessages` 仅保留 text/file 块 | 历史读取丢弃 tool_call/tool_result 块，无法还原提问与答案 |
| 4 | 挂起期间发新消息并保留待答问题 | 未实现 | 框架 `agentscope/app/_manager/_chat_input_queue.py` `_drain_chat_inputs_locked` 遇会话挂起返回 False、普通消息排队；Next 无中断编排 | 挂起时普通消息不处理，Next 侧无中断编排 |
| 5 | 三域删除前以同一提问卡片确认 | 需改造 | `agent-service/tool/server_calendar.py`、`server_plan.py`、`server_classroom.py` 删除工具调 `request_delete_confirm` 两段式；`src/feature/{calendar,plan,classroom}/application/usecases/confirm.ts` | 旧机制为专用确认请求与确认卡片，与 AskUser 提问卡片不同源 |
| 6 | 未经确认不删除的服务端校验 | 已实现（旧证据源） | 删除执行断言 `assertDeleteConfirmed` / `assertPlanDeleteConfirmed` / `assertClassroomDeleteConfirmed` 校验 Redis 确认标记 | 校验依据为旧 Redis 确认标记，非 AskUser 确认答案 |
| 7 | 答案回传后 AI 继续 | 未实现 | `src/app/api/chat/route.ts` 仅触发普通消息；`src/share/ai/agent-client.ts` `triggerChat` 只发送 Msg；无 `ExternalExecutionResultEvent` 回传 | 触发端点与客户端仅支持普通消息 Msg，无外部执行结果回传 |
| 8 | 未作答拦截、已作答不可重复提交 | 未实现 | 旧卡片仅有 submitting/expired 态（`ChatDeleteConfirmCard.tsx`、`useChatThread.ts`） | 无逐题必答校验、已选展示与重复提交防护 |
| 9 | AgentScope 内置 AskUser 装配 | 未实现（框架能力就绪） | agentscope 2.0.12 `tool/_builtin/_ask_user.py`、`app/_router/_schema/_chat.py` `client_builtin_tools`、`app/_service/_toolkit.py` 装配；项目触发聊天未启用 | 框架能力就绪，应用未声明客户端内置工具 |
| 10 | 旧三域确认请求/事件/卡片链路 | 已实现（本期移除） | `src/share/ai/{calendar,plan,classroom}-events.ts`；`src/app/api/internal/{calendar,plan,classroom}/confirm-requests/route.ts`；`ChatDeleteConfirmCard.tsx`；`ChatMessageItem.tsx`；旧单测与 e2e | 旧链路三域复制三套确认事件/部件/适配器，尚未移除 |

### 2.2 相关模块与依赖

- **AgentScope 2.0.12 公共能力**：`AskUser` 为外部工具（`is_external_tool=True`）、参数 1–4 题/题 2–4 选项/选项标签题内唯一/题文唯一、自动提供「其他」、`preview` 字段可选；`ChatRequest.client_builtin_tools` 支持 `["AskUser"]`；Agent 执行到外部工具发 `RequireExternalExecutionEvent` 并挂起，会话状态 `awaiting_external_result`；用户答案以 `ExternalExecutionResultEvent`（`ToolResultBlock` name=AskUser + `AskUserMetadata.answers`）经 `POST /chat/` 恢复；`POST /sessions/{id}/interrupt` 对挂起会话投递 `UserInterruptEvent` 关闭挂起工具调用并结束回复；会话消息持久化 tool_call/tool_result 块，`GET /sessions/{id}/messages` 可读，`GET /sessions/{id}/status` 可探测挂起态。
- **agent-service**：`app.py`（create_app 装配、事件总线、中间件）、`runtime/agent.py`（`StudyBuddyAgent` 固定 dont_ask；AskUser 自带 always permit）、`tool/agent_tools.py` 与 `tool/registry.py`（工具装配）、三域 `server_*.py` 删除工具与 `adapters/{calendar,plan,classroom}.py` 的 `request_delete_confirm` / 删除调用、`events/{calendar,plan,classroom}.py` 事件桥与删除确认事件键。
- **Next 侧**：`src/share/ai/agent-client.ts`、`agent-events.ts`、`chat-stream.ts`；`src/app/api/chat/route.ts`、`src/app/api/chat/messages/route.ts`；`src/feature/chat/`（`useChatThread.ts`、`chat-stream-events.ts`、`ChatMessageItem.tsx`、`ChatDeleteConfirmCard.tsx`、`chat-messages.ts`、`validation.ts`、`requests.ts`、`src/share/locales/zh-CN/chat.json`）；`src/feature/{calendar,plan,classroom}/application/usecases/confirm.ts` 与删除断言；`src/config/routes.ts`；`src/app/api/internal/{calendar,plan,classroom}/confirm-requests/route.ts`。
- **基础设施与测试**：Redis（旧确认标记，随旧链路移除）；PG 业务库与框架库；`tests/unit/share/ai/chat-stream-{calendar,plan,classroom}.test.ts`、`tests/unit/feature/chat/`、`tests/unit/feature/calendar/application/usecases/confirm.test.ts`、`tests/endpoint/{calendar-confirm,plan-confirm,classroom-delete-confirm}.test.ts`、`e2e/{chat-calendar,chat-plan,classroom-ai}.spec.ts`、`agent-service/tests/test_server_{calendar_write,calendar_audit,plan,plan_audit,classroom}.py`。

### 2.3 历史决策与质量基线

- **相关 ADR**：ADR-0029（AgentScope 2.0、python 持久化边界、RedisMessageBus）、ADR-0030（SSE 全链 + AI SDK 生成式 UI，不引第二聊天组件/协议）、ADR-0033（store 居中数据层）、ADR-0035（pino JSON 留痕）、ADR-0039（聊天 markdown 仅 assistant 经 react-markdown、禁 rehype-raw）。
- **既往决策**：AXY-35 D-06（删除确认载体=UI 确认卡片）、D-12（确认请求当轮有效不落库）、BR-3「永不裸删」；AXY-41 D-03/D-10 与 AXY-39 D-02/D-10 复用同型确认卡片与 confirm-delete 链路。本故事 D-01~D-03 取代交互载体与有效期口径，保留「永不裸删」并改证据源为 AskUser 确认答案；旧确认链路整体下线（D-02）。
- **历史质量基线**：分支覆盖率 ≥60%、变异杀死率 ≥70%（变更 src 文件增量口径，单元测试纪律）；接口测试真依赖直连 PG/Redis 不桩接（接口测试纪律）；E2E 对生产构建产物跑且 LLM 调用一律 mock（e2e 测试纪律）；非开发者明确批准禁止真实模型 API 测试（AGENTS.md）；agent-service 唯一测试框架 pytest + pytest-asyncio（ADR-0029）。
- **历史事故与技术债**：旧确认卡片刷新后失效且存在误点风险（AXY-35/41/39 TR-03）；三域复制三套确认事件/部件/adapter 链；旧机制要求模型两段式携 confirmRequestId 再调用。检索范围：`docs/dev/adr/index.md`、`docs/product/AXY-35/AXY-39/AXY-41/`、`src/feature/chat` 与三域 confirm 源码、`agent-service` 工具与事件桥、`.agents/rules/` 测试纪律。

## 3. 术语与数据字典

| 项 | 所属 | 含义/类型 | 约束 | 隐私级别 | 保留策略 |
| -- | ---- | --------- | ---- | -------- | -------- |
| 提问卡片 | 术语 | 对话中呈现 AskUser 提问的界面卡片（标题、说明、问题、选项、其他、提交） | 1–4 题，每题 2–4 选项；不渲染 preview | 公开 | 随会话消息 |
| AskUser 提问（提问批次） | AskUser 提问聚合 | 一次 AskUser 工具调用；唯一标识为工具调用 id | 1–4 题 | 敏感（含用户会话内容） | 随框架会话消息保留，随会话删除清除 |
| 提问条目 | AskUser 提问聚合 | 问题文本、标题（header ≤12 字符）、说明（context 可空）、是否多选、2–4 选项 | 题文批内唯一；选项标签题内唯一 | 敏感 | 随会话 |
| 选项 | 提问条目 | 标签 label、说明 description、preview（不渲染） | 2–4 个/题 | 敏感 | 随会话 |
| 用户答案 | 提问条目 | 所选选项标签列表 selected + 其他自由文本 other（可空） | 至少一项；other 非空时 ≤2000 字 | 敏感 | 随会话消息保留，随会话删除清除；不进日志 |
| 删除确认 | AskUser 提问特化 | 针对日程/学习计划/课堂代码删除的提问，含目标类型、目标标识、对象名称与「确认删除」「取消」选项 | 对象匹配；证据一次性 | 敏感 | 随会话；核验审计仅记录目标标识与结果 |
| 提问状态 | AskUser 提问聚合 | 待作答 / 已作答 / 待稍后作答 | 状态机见 4.2 | 内部 | 随会话 |
| 稍后作答 | 术语 | 对已转入稍后作答的提问提交答案，以新消息送达 AI 继续原任务 | 一次性 | 敏感 | 随会话消息 |
| 旧确认请求 / 旧确认卡片 | 术语（下线） | 旧两段式删除确认的 Redis 标记与专用卡片 | 本期彻底移除 | 内部 | 无（移除） |

## 4. 业务建模

### 4.1 业务实体与聚合

| 实体 | 聚合根 | 唯一标识 | 关键属性 | 归属聚合 |
| ---- | ------ | -------- | -------- | -------- |
| AskUser 提问（提问批次） | 是 | 工具调用 id | 用户标识、会话标识、回复标识、状态、问题数、是否删除确认、删除目标类型/标识/名称 | AskUser 提问聚合 |
| 提问条目 | 否 | (提问批次标识, 问题文本) | 问题文本、标题、说明、是否多选、选项集 | AskUser 提问聚合 |
| 选项 | 否 | (提问批次标识, 问题文本, 选项标签) | 标签、说明、preview（不渲染） | AskUser 提问聚合 |
| 用户答案 | 否 | (提问批次标识, 问题文本) | 所选选项标签集、其他自由文本 | AskUser 提问聚合 |

- 会话 – AskUser 提问：1:N / 提问归 AskUser 提问聚合，会话为框架既有聚合 / 跨聚合仅存会话标识。
- AskUser 提问 – 提问条目：1:1..4 / 同聚合。
- 提问条目 – 选项：1:2..4 / 同聚合。
- 提问条目 – 用户答案：1:0..1（作答后 1:1）/ 同聚合。
- AskUser 提问 – 删除目标（日程条目/计划/课堂代码）：N:1 / 删除目标归业务域聚合，提问仅存类型+标识+名称 / 跨聚合引用目标标识，核验按标识与名称匹配。
- 转入稍后作答的提问 – 会话消息：1:1 / 会话消息归框架既有聚合 / 跨聚合引用消息标识。

### 4.2 状态机

| 状态 | 含义 | 进入条件 | 允许的转换 | 触发事件 |
| ---- | ---- | -------- | ---------- | -------- |
| 待作答 | AI 已发起 AskUser 提问并等待作答（框架会话挂起） | AI 发起有效 AskUser 提问 | →已作答、→待稍后作答 | EV-02 提问已作答、EV-03 提问已转入稍后作答 |
| 已作答 | 用户已提交有效答案，AI 获答案继续 | 待作答或待稍后作答收到有效答案 | 无（终态） | EV-02 / EV-04 |
| 待稍后作答 | 挂起期间用户发送新消息致挂起回合中断，卡片保留可稍后作答 | 待作答时用户发送新消息且中断成功 | →已作答 | EV-04 稍后作答已提交 |

#### 状态不变量与转换规则

- 不变量 I-1：已作答提问的答案不可被覆盖（BR-04）。
- 不变量 I-2：待作答提问必须能由会话持久化状态还原（BR-08）。
- 不变量 I-3：仅待作答且工具调用仍挂起时可走原生答案回传恢复；转入稍后作答后只能通过新消息再次作答（BR-10）。
- 不变量 I-4：同一提问批次未被消费前不得产生第二个有效确认（BR-06）。
- 非法转换：已作答→待作答/待稍后作答；待稍后作答→待作答；空答案直接进入已作答；重复作答；对不存在的提问作答。
- 删除确认结论不是独立状态：其取值（确认删除/取消/其他/未作答）由用户答案派生，核验见 BR-05~BR-07；状态退出后的 UI 反映见 AC-1/AC-3/AC-5/AC-6。

### 4.3 业务规则与不变量

| 规则 | 校验时机 | 违反时 |
| ---- | -------- | ------ |
| BR-01 AskUser 提问必须含 1–4 题、每题 2–4 个不重复选项且题干与题内选项标签唯一；不得自带「其他」选项；preview 不渲染 | 入口校验（工具发起与卡片呈现） | 非法参数由框架拒绝对模型返回工具错误、不呈现可作答卡片；preview 忽略不渲染 |
| BR-02 每题答案必须至少选择一个选项或填写非空「其他」文本，全部题目作答后方可提交 | 入口校验（提交时） | 拦截提交并提示需要先作答，不发起回传 |
| BR-03 单选每题最多一个普通选项且与「其他」互斥；多选可同时选多个普通选项并填写「其他」 | 入口校验（提交时） | 拒绝提交并提示不符合单选/多选规则 |
| BR-04 已作答提问不得再次提交，卡片必须显示已选答案 | 状态转换前（入口校验） | 拒绝重复提交并保持原答案 |
| BR-05 删除日程/学习计划/课堂代码前必须存在针对同一目标对象且用户答案为「确认删除」的 AskUser 删除确认；取消、其他或未作答不得删除 | 状态转换前（删除工具执行前） | 拒绝执行删除，零写副作用，对象保持存在 |
| BR-06 删除确认证据必须绑定本人会话与目标对象（类型+标识+名称），一次性核验消费，不得以普通文本「确认删除」或伪造入参替代 | 入口校验 + 状态转换前 | 拒绝删除并提示需重新确认，零写副作用 |
| BR-07 删除确认提问必须写明待删除对象名称并提供「确认删除」「取消」两个选项 | 入口校验（发起与核验时） | 确认内容与目标或选项不匹配视为无有效确认，拒绝删除；卡片文案以验收断言兜底 |
| BR-08 待作答提问必须在刷新页面或重新进入会话后仍原样呈现且可作答 | 事件处理中（页面加载/状态读取） | 无法还原时不得呈现可提交卡片，呈现失效并提示重新发起 |
| BR-09 待作答提问存在时用户发送新消息，系统必须自动中断挂起回合后再正常回复新消息，原提问卡片保留为待稍后作答 | 入口校验（发送新消息前） | 中断失败则不发送新消息、保留待作答并提示重试 |
| BR-10 已转入稍后作答的提问再次作答必须作为新消息送达 AI 继续原任务；删除确认类不得直接执行删除，必须重新发起删除确认提问卡片并重新作答 | 入口校验（再次作答提交时）+ 状态转换前（删除前） | 直接删除被拒绝并要求重新确认；普通提问的稍后作答作为新消息送达 |
| BR-11 答案回传必须对应本人会话中处于待作答的同一提问与工具调用，答案结构必须符合 AskUser 答案契约（题干逐字对应、选项标签取自该题选项、其他文本在限内） | 入口校验（答案回传端点） | 拒绝回传并提示卡片已失效/重新加载，提问状态不变 |
| BR-12 答案回传或恢复执行的下游步骤失败时，提问必须保持待作答且不重复消费已作答结果 | 事件处理中（回传与恢复链路） | 返回失败提示可重试，不重复入会话消息、不重复执行后续写操作 |
| BR-13 每次 AskUser 提问上限 1–4 题、每题 2–4 个选项；「其他」自由文本非空时 ≤2000 字（沿用聊天上限）；每轮有效 AskUser 提问调用至多一次（工具发起即挂起等待） | 入口校验（发起与提交时） | 超限提问由框架拒绝；超限或空「其他」提交被拦截并提示 |

### 4.4 角色权限矩阵

| 操作 | 会话所属用户 | 其他已认证用户 | AI / 系统（会话内） |
| ---- | ------------ | -------------- | ------------------- |
| AI 发起 AskUser 提问（EV-01） | 拒绝 | 拒绝 | 允许（仅本人会话内模型调用） |
| 查看提问卡片（含刷新恢复） | 允许（仅本人会话） | 拒绝 | 允许（仅转发本人会话事件） |
| 提交答案恢复（EV-02） | 允许（仅本人会话且待作答） | 拒绝 | 拒绝（AI 不得代答） |
| 发送新消息触发挂起回合中断并转入稍后作答（EV-03） | 允许（仅本人会话） | 拒绝 | 允许（自动中断编排） |
| 对转入稍后作答的提问再次作答（EV-04） | 允许（仅本人会话且已转入稍后作答） | 拒绝 | 允许（作为新消息送达） |
| AI 删除日程/计划/课堂代码（凭确认答案） | 允许（仅本人会话且已确认） | 拒绝 | 允许（仅持有效确认证据） |

### 4.5 领域事件表

| 事件 | 载荷 | 生产者→消费者 | 幂等/重试 | 审计 |
| ---- | ---- | ------------- | --------- | ---- |
| EV-01 提问已发起 | 提问批次标识（工具调用 id）、用户标识、会话标识、回复标识、1–4 提问条目（题文/标题/说明/多选/2–4 选项）、是否删除确认及目标类型/标识/名称 | Agent 运行时（框架事件流）→ Next 加工层 → 前端提问卡片 | 按工具调用标识去重；事件流顺序消费；刷新从会话持久化状态重建 | 否（对话内容；删除核验另记 EV-05） |
| EV-02 提问已作答 | 提问批次标识、工具调用标识、用户标识、会话标识、各题答案（所选选项标签、其他文本）、作答时刻 | 用户（经 Next 答案回传）→ Agent 运行时（恢复继续） | 一次性，已作答拒绝重复提交；回传失败可重试 | 否（删除动作由 EV-05 与删除工具留痕） |
| EV-03 提问已转入稍后作答 | 提问批次标识、用户标识、会话标识、回复标识、原因（用户发送新消息）、转入稍后作答时刻 | Agent 运行时/会话编排（中断成功）→ 前端卡片状态与历史重建 | 同批次只转入稍后作答一次；中断失败不产生事件 | 否 |
| EV-04 稍后作答已提交 | 提问批次标识、用户标识、会话标识、各题答案、稍后作答消息标识、稍后作答时刻 | 用户（稍后作答）→ Agent 运行时（作为新消息继续原任务） | 按提问批次一次性；失败由用户重发新消息 | 否 |
| EV-05 删除确认已核验 | 提问批次标识、用户标识、会话标识、目标类型/标识/名称、核验结果（通过/拒绝）、拒绝原因码、时刻 | 业务域删除校验（日历/计划/课堂代码）→ 删除执行与审计日志 | 同一证据一次性消费；重复调用因已消费被拒 | 是——记录用户/会话/目标类型与标识/结果，不记录目标名称、选项与「其他」自由文本 |

### 4.6 外部依赖与数据所有权

| 外部系统/模块 | 依赖内容 | 数据所有权 | 契约形式 |
| ------------- | -------- | ---------- | -------- |
| AgentScope 2.0.12 框架（agent-service） | 写/事件：AskUser 提问、外部执行结果、挂起回合中断、会话事件流与持久化消息读取 | 会话、消息、挂起状态与提问状态归框架存储 | 框架公共 API/事件（`/chat/`、`/sessions/{id}/stream`、`/sessions/{id}/messages`、`/sessions/{id}/status`、`/sessions/{id}/interrupt`） |
| 前端浏览器（提问卡片执行端） | 读/写：呈现提问、回传答案、触发中断 | 无持久数据所有权（传输态） | Next 统一接口端点 |
| Next 业务域（日历/计划/课堂代码） | 写：删除执行与确认证据核验 | 业务数据归业务库 | 既有业务端点与内网接口 |
| Redis | 旧确认标记读/写（本期移除）；无新增持久数据 | 无（旧为可过期状态，下线） | 既有基础设施（ADR-0016） |

## 5. 方案与技术可行性

### 5.1 实现路径

选定路径：复用 AgentScope 2.0.12 内置 `AskUser`（客户端内置工具），触发聊天时声明 `client_builtin_tools: ["AskUser"]`；框架遇到外部工具会挂起会话并发出 `RequireExternalExecutionEvent`；Next 加工层新增消费并映射为通用提问卡片部件；用户提交答案经 Next 新回传通道以 `ExternalExecutionResultEvent`（`ToolResultBlock` name=AskUser + `AskUserMetadata.answers`）回到框架恢复会话续流；刷新由框架持久化的会话消息（tool_call/tool_result 块）与挂起状态重建卡片；挂起期间发新消息走框架公开中断端点（`POST /sessions/{id}/interrupt` → `UserInterruptEvent`），成功后发送新消息，原卡片转待稍后作答。三域删除工具不再调旧 confirm-requests 两段式，改校验 AskUser 确认答案证据（服务端按本人会话与目标对象绑定一次性核验）；旧确认端点、Redis 标记、CUSTOM 确认事件与前端删除确认卡片同步移除。无新增依赖与技术选型，不涉新 ADR；备选自建提问协议或扩展旧确认请求均否决：框架内置 AskUser 已具备目标能力，自建重复造轮子并绕开框架。

### 5.3 技术风险与缓解

| 风险 ID | 风险 | 影响 | 缓解 |
| ------- | ---- | ---- | ---- |
| TR-01 | 挂起回放无 REPLY_END，现有流式加工层以 finish 退出消费 | 提问后请求悬挂、界面忙碌态不结束 | 加工层将 `REQUIRE_EXTERNAL_EXECUTION` 映射为提问卡片部件并结束本轮响应；单测覆盖挂起收尾 |
| TR-02 | 挂起时普通消息被框架队列跳过 | AC-5 新消息无回复 | 发送前检测待作答→调用框架公开中断→待回合结束后发送新消息；失败不发送、保留待答并提示重试（D-01） |
| TR-03 | 历史读取仅保留 text/file 块，提问与答案丢失 | 刷新无法还原卡片与作答态 | 扩展历史读映射按 AskUser 工具调用/结果重建卡片、已答/待稍后作答状态；接口测试覆盖刷新重建 |
| TR-04 | 删除确认证据核验实现偏差（安全基线/目标详见 6.1 越权控制） | 未经同意删除风险 | 按 6.1 目标实现服务端绑定与一次性核验，旧链路移除后补负例测试（BR-05/BR-06） |
| TR-05 | 多题/多选/「其他」答案结构漂移 | 框架校验失败、会话挂起卡死 | 前后端按 AskUser 答案元数据契约复验，非法答案入口拒绝并提示；单测覆盖边界 |
| TR-06 | 挂起/中断/刷新与流式 UI 状态竞态 | 消息错位、重复提交 | 沿用事件游标位点与回复标识归属校验，续流不重置累积消息；并发/刷新场景测试覆盖 |

## 6. 质量指标

### 6.1 安全

| 项 | 基线 | 目标 | 验证方式 |
| -- | ---- | ---- | -------- |
| 注入防护 | 聊天 markdown 仅 react-markdown、不启用 rehype-raw，输入有 zod 校验；旧确认卡片字段只读 | 提问题干/说明/选项/答案按纯文本呈现不执行 HTML；「其他」文本长度与结构校验；不新增外部披露面 | 单元测试渲染与校验 + 评审 |
| 越权控制 | 会话读写按 Better Auth 会话归属校验；旧确认请求按用户隔离（Redis 键带用户标识） | 查看提问、提交答案、中断发新消息、稍后作答均校验本人会话；他人不可读取/作答/中断；删除确认证据绑定本人会话与目标且一次性 | 接口测试（跨用户拒绝且数据未动）+ 评审 |
| 审计日志 | pino JSON 留痕；三域删除工具成功/失败记录对象 id、user_id、session_id | 保留删除留痕并新增删除确认核验结果日志（用户/会话/目标类型与标识/结果/原因码），不记录目标名称、选项与「其他」自由文本 | 单元测试日志断言 + 评审 |

### 6.2 性能与四维合一

| 维度 | 项 | 基线 | 目标 | 验证方式 |
| ---- | -- | ---- | ---- | -------- |
| 性能 | 提问卡片呈现与答案回传 | 现有聊天 SSE 流逐帧下发；无提问回传通道 | 提问事件随现有事件流实时下发不新增轮询；答案回传单次请求；刷新恢复随历史加载一次读取 | 接口测试 + 耗时检查（不新增定时轮询） |
| 性能 | 每轮提问调用与载荷上限 | 无提问协议 | 每轮至多一次有效 AskUser 挂起；1–4 题×2–4 选项；「其他」文本 ≤2000 字 | 单元+接口边界用例 |
| 可靠性 | 提问状态持久与恢复 | 旧确认卡片刷新失效（当轮有效） | 待作答刷新/重进可恢复；中断与回传失败可重试不丢提问 | 接口测试 + E2E（刷新/失败重试） |
| 可用性 | 挂起期间继续对话 | 挂起时新消息排队不回复 | 自动中断挂起回合后新消息正常回复，卡片保留可稍后作答 | E2E |
| 兼容性 | 既有链路与接口壳 | SSE+AI SDK、统一接口壳、三域删除接口 | 沿用既有链路不引第二聊天组件/通道；旧链路移除后无残留引用；类型检查、lint 与受影响测试全绿 | 单测+接口+E2E+静态检查 |
| 可观测性 | 关键状态转换留痕 | pino JSON；旧确认仅删除留痕 | 发起/作答/转入稍后作答/稍后作答提交/核验失败日志可追踪，不含答案正文 | 单元测试日志断言 + 评审 |
| 合规 | 外部披露与数据边界 | 无外部提供方新增；会话数据存框架库，记忆域例外不变 | 无新增对外披露面；提问与答案随会话存储与删除，不进日志 | 评审 |
