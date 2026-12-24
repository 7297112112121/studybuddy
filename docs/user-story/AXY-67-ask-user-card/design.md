---
title: "设计决策记录: AI 提问卡片"
description: "以 AgentScope 内置 AskUser 统一承载 AI 提问与确认,删除确认改为 AskUser 证据校验,旧三域确认链路下线"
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
  - ./proposal-appendix
  - ../../dev/adr/ADR-0029
  - ../../dev/adr/ADR-0030
  - ../../dev/adr/ADR-0031
  - ../../dev/adr/ADR-0039
normative_language: zh-CN
---

# 设计决策记录: AI 提问卡片

> 定位：代码即设计——契约、测试、骨架是设计本体。本文件只记「当初为什么这样设计」：当时的约束、考虑与否决过的备选、当时未考虑到的盲区、确认记录；不描述代码可读出的结构与规格，不复述 story / AC / proposal（引用编号与 D-xx）。回溯排查按 C-xx / D-xx / B-xx 取用。

## 1. 设计约束（设计当时）

| # | 约束 | 类别 | 来源 | 失效条件 |
| - | ---- | ---- | ---- | -------- |
| C-01 | 提问与答案回传只能走 AgentScope 2.0.12 内置 `AskUser` 外部工具协议：`ChatRequest.client_builtin_tools=["AskUser"]` 装配，事件面为 `RequireExternalExecutionEvent` / `ExternalExecutionResultEvent` / `ToolResultEndEvent`，答案 metadata 必须符合 `AskUserMetadata` | 环境 | proposal 5.1、AgentScope 源码 `tool/_builtin/_ask_user.py`、`app/_router/_schema/_chat.py` | 框架升级改变 AskUser 协议 |
| C-02 | 挂起回合（`awaiting_external_result`）不产出 `REPLY_END`；框架阻塞等待外部结果，挂起期间新普通消息只会排队不被处理 | 环境 | AgentScope `agent/_agent.py`、`app/_service/_chat.py` | 框架支持挂起时并发处理普通消息 |
| C-03 | 挂起时自动中断只能走框架公开中断入口（`POST /sessions/{id}/interrupt`），中断后由框架关闭 pending tool call 并落 `interrupted`，旧确认证据不可复用（D-03） | 业务规则 | proposal D-01、D-03 | 需求改为允许继续等待 |
| C-04 | 删除确认证据必须绑定本人会话、目标类型/标识/名称与同轮回复，一次性消费；普通文本「确认删除」或模型伪造参数不得作为证据（BR-05/BR-06） | 安全 | proposal-appendix BR-05、BR-06、6.1 | 长期 |
| C-05 | 审计日志仅允许记录用户/会话/目标类型与标识/结果/原因码，禁止记录目标名称、选项与 other 自由文本（EV-05） | 安全 | proposal-appendix EV-05 | 长期 |
| C-06 | 旧三域 confirm-requests / 删除确认卡片链路彻底下线（D-02），无迁移兼容包袱 | 业务规则 | proposal D-02 | 长期 |
| C-07 | 选项能力为提案基础版：单选/多选/其他自由输入、最多 4 题、2–4 选项、other 非空 ≤2000（沿用 `CHAT_TEXT_MAX`）、不渲染并排预览；`AskUser` 选项 schema 的 `preview` 字段容缺剥离 | 业务规则 | proposal 2.1、BR-01/BR-13、D-06 | 后续故事扩展 |
| C-08 | 待作答状态跨刷新恢复只能依赖框架持久化会话消息（assistant tool_call/tool_result 块 + user metadata），Next 不新增业务表与 Redis 键 | 环境 / 存量兼容 | ADR-0016、现有 `listSessionMessages` 读路径 | 引入新持久化存储 |
| C-09 | 前端答案回传复用现有 AI SDK UI message 流：活跃答案不新增 user 气泡续写同一 assistant 消息，稍后作答作为新用户消息走既有触发端点 | 存量兼容 | `node_modules/ai` submit-message 语义 | AI SDK 升级改变流语义 |
| C-10 | agent-service 工具可经 `FunctionTool(is_state_injected=True)` 读取 `AgentState`（`_agent_state` 参数由框架从入参 schema 隐藏）并持久化 `middle_context` | 环境 | AgentScope `tool/_utils.py`、`state/_state.py` | 框架移除状态注入 |
| C-11 | 设计阶段不新增依赖、不改 Drizzle schema/迁移、不提交不推送；实现阶段除 PR/收束外默认推进 | 环境 / 风险 | product_design 硬门禁、用户确认记录 | 用户另行指示 |

## 2. 数据流向决策

| 决策 ID | 路径与处置（复用 / 小改 / 大改 / 新建） | 理由 | 依据约束 | 否决的备选与原因 | 落点 |
| ------- | ---------------------------------------- | ---- | -------- | ---------------- | ---- |
| D-01 | 任意对话触发（`POST /api/chat`）→ `triggerChat` 请求体固定附 `client_builtin_tools:["AskUser"]` → 框架装配内置 `AskUser`；处置：小改 | 不附工具列表则框架不装配 AskUser，模型无法发起提问 | C-01 | 在 agent 定义里持久化配置（不在本故事范围，改动面大且框架仅支持每请求传递） | `src/share/ai/agent-client.ts` triggerChat |
| D-02 | 框架 `REQUIRE_EXTERNAL_EXECUTION`（含 AskUser tool_calls）→ `chat-stream` 校验 AskUser 入参 → 写非 transient `data-ask-user`（status=pending，含 questions 与 toolCallId/replyId）→ 写 `finish` 并终止本次流消费；处置：新建消费面 | 挂起回合无 `REPLY_END`，若等 `REPLY_END` 前端一直忙碌且卡片无法渲染；`finish` 让前端退出 streaming 态并允许作答/发新消息 | C-01、C-02、C-07 | 等 `REPLY_END`（挂起态永不产出，前端永久忙碌——否决）；transient 部件（刷新丢失，违反 AC-4——否决） | `src/share/ai/agent-events.ts`、`src/share/ai/chat-stream.ts`、`src/share/ai/ask-user.ts` |
| D-03 | 活跃卡片作答：前端 `sendMessage(undefined,{body:{askUserAnswer}})` + transport `prepareSendMessagesRequest` 切到 `POST /api/chat/ask-user` → 服务端校验所有权/挂起态/当前 reply 匹配/答案逐题规则 → 取 cursor → `POST /chat/` 回传 `ExternalExecutionResultEvent`（ToolResultBlock name=AskUser、state=success、metadata=AskUserMetadata、output=逐题文本）→ 订阅 after cursor → `chat-stream` 收 `TOOL_RESULT_END`/`EXTERNAL_EXECUTION_RESULT` 写 `data-ask-user`（answered + answers，完整 data）并续写后续文本；处置：新建 | 续流复用同一 assistant 消息，答案不新增 user 气泡；`AskUserMetadata` 由框架校验并落入 tool_result 供模型与删除工具读取 | C-01、C-05、C-09 | 答案走普通 `triggerChat`（框架会在挂起态排队不恢复——否决）；前端先本地改卡再调普通接口（无法让框架恢复 pending 回合——否决） | `src/app/api/chat/ask-user/route.ts`、`src/share/ai/agent-client.ts` resumeChatWithAskUserAnswer、`src/share/ai/chat-stream.ts`、`src/feature/chat/presentation/components/useChatThread.ts` |
| D-04 | 挂起时用户发新消息：前端 `send()` 发现存在 pending `data-ask-user` → 先调 `POST /api/chat/interrupt`（服务端核状态，`awaiting_external_result` 时调框架 interrupt 并轮询 status 至非挂起/超时）→ 成功则本地把对应卡片置 deferred（保留题目，待稍后作答），失败则提示且不发新消息不改变卡片；处置：新建 | 满足 AC-5 与 BR-09；框架挂起期普通消息仅排队，必须中断才能让新消息得到回应 | C-02、C-03 | 前端直接发消息排队（永不回应——否决）；后端在 `/api/chat` 内隐式中断（用户不知情且卡片状态难同步——否决） | `src/app/api/chat/interrupt/route.ts`、`src/share/ai/agent-client.ts` interruptSession/getSessionStatus、`useChatThread.ts` |
| D-05 | 稍后作答：deferred 卡片作答 → 前端拼回答摘要作为新用户消息，`sendMessage({text},{body:{deferredAskUserAnswer}})` 走 `POST /api/chat` → 服务端校验 invocation 处于 deferred 且答案有效 → `triggerChat` 把 `metadata.askUserLaterAnswer{toolCallId,replyId,answers}` 写主 user 消息 metadata → 成功后本地把卡片置 answered；处置：新建 | 稍后作答本质是新消息；答案 metadata 随框架持久化 user 消息，刷新后历史重建可知已作答（AC-4/AC-6）；删除类目标由 agent-service 拒绝旧证据并要求重新发起卡片（D-03） | C-04、C-08 | 改写 assistant tool_result（历史消息不可变——否决）；不持久化答案（刷新后卡片回到待作答——违反 AC-6——否决） | `src/feature/chat/validation.ts`、`src/app/api/chat/route.ts`、`src/share/ai/agent-client.ts` triggerChat、`useChatThread.ts` |
| D-06 | 刷新/重进历史重建：`listSessionMessages` 保留 tool_call/tool_result 块与 user metadata → 由 assistant 消息的 AskUser tool_call（submitted 无 result = pending；success+有效 metadata = answered；interrupted = deferred）重建 `data-ask-user`，并用后续 user 消息 `askUserLaterAnswer` 覆盖为 answered；无文本但有该部件的 assistant 消息保留；处置：小改 | 待作答与已作答状态唯一真源是框架持久化消息，不新增表/Redis（C-08） | C-08、C-01 | 前端只靠本地状态（刷新丢失——否决）；Next 新建卡片表并双写（与框架消息双真源，易漂移——否决） | `src/share/ai/agent-client.ts` listSessionMessages、`src/feature/chat/validation.ts` chatMessageViewSchema、`src/feature/chat/domain/chat-messages.ts` toUiMessages |
| D-07 | 选项校验：共享 `src/share/ai/ask-user.ts` 定义 AskUser 参数/答案/卡片数据 zod 契约与 `validateAskUserAnswers`（逐题对应、全题作答、标签属选项、单选互斥、多选并存、other 非空 ≤2000、至少一项）与 `formatAskUserOutput`；前端表单、Next 端点、历史重建同源引用；处置：新建 | 校验纪律单一真源，双端共用，避免答案格式与 `AskUserMetadata` 漂移 | C-01、C-07 | 仅前端校验（绕过可伪造——违反 BR-11）；仅服务端校验（前端空答案提示延迟——违反 AC-6） | `src/share/ai/ask-user.ts` |
| D-08 | 删除工具证据校验：三域删除工具改 `is_state_injected=True`；首次调用取 Next 只读目标规范信息（新增 `GET /api/calendar/entries/{id}`、`GET /api/plans/{id}`，课堂复用现有 `GET /api/classroom/codes/{codeId}`），在 `AgentState.middle_context` 写 pending 确认意图（当前 reply_id + 目标类型/标识/名称 + 服务端生成完整 AskUser questions JSON）并返回指令让模型逐字调用 AskUser；同一回复再次进入删除工具时，扫描当前回复 assistant 消息中 AskUser tool_call 入参与 expected 逐字一致、且同 id tool_result metadata 经 `AskUserMetadata` 校验：仅 selected==["确认删除"] 且 other 空视为有效确认，一次性消费并记 consumed；取消/其他/无效/无结果/跨回复/目标变化/已消费一律零删除并写结构化审计（仅 user/session/target_type/target_id/result/reason）；处置：大改 | 确认证据来自用户通过卡片提交并经框架写入 tool_result 的 metadata，普通文本与伪造参数不构成证据；意图与 consumed 随 `AgentState` 持久化，无新表无 Redis；框架负责会话归属鉴权 | C-04、C-05、C-10 | 保留 confirm-requests Redis 标记再由工具查证（旧链路未下线且双写——违反 D-02/C-06——否决）；仅靠模型在文本里复述用户确认（可被提示注入伪造——违反 BR-06——否决）；在 Next 侧校验确认（删除工具在 python，需回传上下文，边界更重） | `agent-service/tool/delete_guard.py`、`tool/server_{calendar,plan,classroom}.py`、`adapters/{calendar,plan,classroom}.py`、Next 两读端点 |
| D-09 | 旧链路下线：删除三域 `confirm.ts`、`internal/*/confirm-requests` 路由、`calendar/confirm-delete` 路由、三域 validation 旧确认 schema、DELETE query `confirmRequestId` 解析与 service 断言、`confirmCalendarDelete` 请求函数、旧 `*_DELETE_CONFIRM_*` 事件常量与 `chat-stream` 旧映射、旧卡片 `ChatDeleteConfirmCard` 与 `chat.json` 旧 confirmCard 文案、旧错误码；agent-service 移除 `request_delete_confirm` 与两段式分支 | 方案 B 唯一确认证据是 AskUser；保留旧链路会形成双确认通道与误用入口 | C-06 | 保留但禁用（死代码与旧错误码长期漂移——否决）；保留 Redis 写入仅作兼容（无消费方且违反 C-06——否决） | 计划任务 T-15/T-16/T-17（见 plan.md） |

失败传播终点：参数校验失败与答案不合法（`ASK_USER_INVALID` / 字段错误）在 `/api/chat/ask-user` 与 `/api/chat` 统一接口信封返回 400，不触发框架写入，卡片保持原状态可重试；待作答 invocation 不存在或非当前会话/回复（`ASK_USER_NOT_FOUND` 404）与状态不允许（`ASK_USER_NOT_PENDING` 409）返回统一信封，前端卡片呈失效/错误提示；下游 agent-service 不可用或中断超时（`ASK_USER_INTERRUPT_FAILED` 503 等）返回统一信封，前端保留 pending/deferred 卡片并提示重试，不本地改写为已作答（BR-12）；流内 AI 失败仍由既有 `error` 帧与 `AI_REPLY_FAILED` 呈现；删除证据不充分在 agent-service 工具内拒绝并回执模型文本，不调用删除写端点，审计留痕。

## 3. 模块划分决策

| 决策 ID | 模块与处置（复用 / 小改 / 大改 / 新建） | 理由 | 依据约束 | 否决的备选与原因 | 落点 |
| ------- | ---------------------------------------- | ---- | -------- | ---------------- | ---- |
| M-01 | AskUser 共享契约：新建 | 参数/答案/卡片数据/validation/output 格式化单一真源 | C-01、C-07 | 分散在各消费文件 | `src/share/ai/ask-user.ts` |
| M-02 | Agent 事件消费面：小改 | 扩展事件 union 以承载外部执行请求与工具结果 | C-01 | 在 chat-stream 局部放宽解析 | `src/share/ai/agent-events.ts` |
| M-03 | chat-stream 转换器：小改 | 新增 AskUser 挂起/结果映射，移除旧确认映射 | D-02、D-09 | 新建并行转换器（重复 SSE 解析） | `src/share/ai/chat-stream.ts` |
| M-04 | agent-client 内网访问端：大改 | 新增 AskUser 回传/中断/状态查询与历史重建，触发体附工具列表与稍后作答 metadata | D-01、D-03~D-06 | 端点各自散写 fetch | `src/share/ai/agent-client.ts` |
| M-05 | chat 域校验：小改 | 触发入参可选 `deferredAskUserAnswer`，消息视图增加 `data-ask-user` 部件，新增 ask-user/interrupt 入参 schema | D-05、D-06、校验纪律 | 路由内联 zod | `src/feature/chat/validation.ts` |
| M-06 | chat 端点：新建 `ask-user`、`interrupt`；小改 `route` | 活跃答案与中断需独立入口；普通触发读取稍后作答字段 | D-03~D-05 | 单端点按字段分支（stream 与 JSON 响应语义混杂，契约切面难统一） | `src/app/api/chat/ask-user/route.ts`、`src/app/api/chat/interrupt/route.ts`、`src/app/api/chat/route.ts` |
| M-07 | 错误码与路由词汇：小改 | 新增 AskUser 错误码/状态；删除旧确认码与旧路由；新增端点词汇 | 异常处理纪律、异常码同上登记 | 复用通用 400/500（前端无法区分重试与失效） | `src/share/ai/error.ts`、`src/config/routes.ts` |
| M-08 | 通用提问卡片组件：新建 | 纯展示组件承载单/多选、其他输入、已作答/待稍后作答/失效/提交中；状态与校验上抛 | 组件设计方法、D-07 | 复用旧 `RoleConfirmCard`（字段形态不匹配，旧链路下线） | `src/feature/chat/presentation/components/ChatAskUserCard.tsx` |
| M-09 | 消息渲染与线程编排：小改 | `ChatMessageItem` 按 `data-ask-user` 部件渲染卡片；`useChatThread` 接管答案提交、稍后作答、发送前中断、transport 端点切换与错误态；移除旧 confirm 回调 | D-03~D-05 | 新建线程 hook（消息流与历史逻辑重复） | `ChatMessageItem.tsx`、`ChatMessageList.tsx`、`ChatThread.tsx`、`useChatThread.ts`、`chat-messages.ts` |
| M-10 | 文案：小改 | 新增 `askUser` 文案节点，删除旧 confirmCard 节点 | 术语约束 | 硬编码中文 | `src/share/locales/zh-CN/chat.json` |
| M-11 | 删除目标只读端点：新建（calendar/plan GET） | 删除工具取规范名称/存在性校验；课堂已有 GET | D-08 | 从列表端点前端筛选（工具侧无列表分页/权限契约，成本高） | `src/app/api/calendar/entries/[id]/route.ts` GET、`src/app/api/plans/[id]/route.ts` GET，配套 queries/usecase |
| M-12 | 删除证据校验模块：新建 | 三域同构的证据生成/校验/一次性消费/审计逻辑集中收敛 | D-08、C-05 | 三域各自复制（证据口径漂移风险） | `agent-service/tool/delete_guard.py` |
| M-13 | 三域删除工具与适配器：大改 | 改状态注入工具，去两段式 confirm-requests，保留 changed 事件 | D-08、D-09 | 只改日历域（三域口径不一致） | `agent-service/tool/server_{calendar,plan,classroom}.py`、`adapters/{calendar,plan,classroom}.py`、`events/{calendar,plan,classroom}.py` |
| M-14 | 旧确认链路清理：删除 | 彻底移除三域旧链路与测试 | D-09、C-06 | 见 D-09 | 见 plan.md T-15~T-17 |

契约与数据模型变更摘要：无 Drizzle 表/迁移变更。新增 `src/share/ai/ask-user.ts`（常量、`AskUserQuestion/AskUserAnswer/AskUserData/AskUserInvocation` schema 与 `validateAskUserAnswers`、`formatAskUserOutput`）；`agent-events.ts` 增加 `REQUIRE_EXTERNAL_EXECUTION`、`TOOL_RESULT_END` 事件；`chat-stream.ts` 增加 options 参数（`askUserInvocations` 注入）；`agent-client.ts` 增加 `resumeChatWithAskUserAnswer`、`interruptSession`、`getSessionStatus` 与历史重建扩展；`feature/chat/validation.ts` 增加 `data-ask-user` 消息部件、`askUserAnswerRequestSchema`、`chatInterruptRequestSchema`、`chatTriggerSchema.deferredAskUserAnswer`；`error.ts` 增加 `ASK_USER_NOT_FOUND/ASK_USER_NOT_PENDING/ASK_USER_INVALID/ASK_USER_INTERRUPT_FAILED`；`routes.ts` 增加 `chatAskUser/chatInterrupt` 并移除旧确认路由词汇；agent-service 新增 `tool/delete_guard.py` 公共接口（`DeleteTarget`、`DeleteEvidence`、`build_delete_confirmation_questions`、`check_delete_evidence`、`record_delete_audit`）。

## 4. 当时未考虑到的与待确认项

| # | 类别 | 内容 | 当时原因 | 后续处置 |
| - | ---- | ---- | -------- | -------- |
| B-01 | 未考虑到 | 模型可能不逐字使用服务端生成的 questions：D-08 要求 tool_call 入参与 expected 逐字一致，若模型改写措辞将导致证据无效、删除被拒（安全上偏向拒绝） | 受 C-04 证据严格性所限暂定 | 待实现期观察拒答率，必要时改为结构化等价比对（需新增设计决策） |
| B-02 | 未考虑到 | 同一回复内模型连续调用两次删除工具（第一次生成意图，第二次在看到用户确认前调用）：第二次仍无 AskUser tool_result，按无证据拒绝 | 设计时按正常工具循环推定 | 待实现期验证模型行为；按现状即安全拒绝 |
| B-03 | 待确认 | `AskUser` 成功回传后框架写入的 `ToolResultEndEvent.metadata` 是否原样携带 `AskUserMetadata`（源码显示 `_save_to_context` 前 yield 含 metadata，但事件桥序列化字段需实现期核对） | 设计调研所见 | 实现期以真实事件样例核对，若缺字段则从 `ExternalExecutionResultEvent` 或历史消息回落读取 |
| B-04 | 未考虑到 | 历史重建时 `last-opened` / 课堂 domain 副作用与只读 GET 无冲突已确认；但 `GET /api/plans/{id}` 与 `GET /api/calendar/entries/{id}` 的响应视图是否需要完整条目字段供 UI 其他调用方复用未定 | 设计仅按删除工具所需最小字段规划 | 实现期按现有 queries 视图直接复用，不新增不必要字段 |

> 如实登记当时状态，不事后美化；没有则写「无」。

## 5. 确认记录

| 步骤 | 确认项（大改 / 新建） | 确认人 | 日期 | 结论 | 备注 |
| ---- | --------------------- | ------ | ---- | ---- | ---- |
| 步骤 1 | D-01~D-09（数据流向新建/大改） | 海渝 | 2026-12-23 | 确认 | 用户指示「除PR外，一律同意」；PR/收束仍除外 |
| 步骤 2 | M-01~M-14（模块新建/大改/删除） | 海渝 | 2026-12-23 | 确认 | 同上 |

## 6. 后续修订

| 日期 | 修订内容 | 原因 | 关联 |
| ---- | -------- | ---- | ---- |
| 2026-12-23 | 初版落盘 | — | — |
| 2026-12-23 | 实现补充：`delete_guard` 增加 `resolve_reply_agent_name`（按 `AgentState.reply_id` + assistant 角色回溯作者名，工具闭包不持有 agent 名） | D-08 工具侧无法从凭据闭包取得 agent 名称 | D-08、T-13 |
| 2026-12-23 | 实现补充：删除目标取数失败/空名称统一写结构化拒绝审计 `target_load_failed`；删除写失败写 `delete_failed`，成功写 `deleted` | 审计结果码落定（仍只含标识与原因码） | D-08、EV-05 |
| 2026-12-23 | 实现补充：旧 `RoleConfirmCard` 无消费方，随旧确认卡片一并删除；旧 endpoint 确认测试替换为删除目标只读/无 query 删除端点测试 | T-16 旧链路彻底下线 | D-09、T-16 |
