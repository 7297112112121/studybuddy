---
title: "实施计划与执行记录: AI 提问卡片"
description: "AskUser 统一提问卡片、删除确认证据化与旧三域确认链路下线的任务池与波次编排"
sidebar_position: 4
version: 1.0
status: approved
based_on_proposal: 1.0
based_on_design: 0.1
approved: 2026-12-23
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

# 实施计划与执行记录: AI 提问卡片

> 定位：记录任务池、波次编排依据与执行过程——为什么这样排、据什么判并行或串行、执行中偏离了什么及原因。任务、契约与测试定义不复制，指针指向 design.md D-xx 与代码路径。status：draft（实现计划初稿）→ approved（计划批准门通过）→ done（收束）。

## 1. 任务池（场景与契约 / 测试映射）

| 任务 | 目标（让哪个测试靶由红变绿） | 场景 | 落点 | 测试靶 |
| ---- | ---------------------------- | ---- | ---- | ------ |
| T-01 | 实现 `validateAskUserAnswers` 与 `formatAskUserOutput`（逐题对应/全题/标签/单选互斥/多选并存/other 界/输出格式） | S02-S06 | `src/share/ai/ask-user.ts` | `tests/unit/share/ai/ask-user.test.ts` |
| T-02 | `chat-stream` 接 `REQUIRE_EXTERNAL_EXECUTION` → pending `data-ask-user` + finish、`TOOL_RESULT_END`/`EXTERNAL_EXECUTION_RESULT` → answered/deferred 完整 data（options 注入），移除三域旧确认 CUSTOM 映射 | S08-S11、S21 | `src/share/ai/chat-stream.ts` | `tests/unit/share/ai/chat-stream-ask-user.test.ts`、`tests/unit/share/ai/chat-stream.test.ts` |
| T-03 | `agent-client`：`triggerChat` 固定 `client_builtin_tools=["AskUser"]` 与 `metadata.askUserLaterAnswer`；实现 `resumeChatWithAskUserAnswer`/`interruptSession`/`getSessionStatus`/`readSessionAskUserState`；`sessionMessagesSchema` 保真 tool 块与 user metadata，`listSessionMessages` 重建 `data-ask-user`（pending/answered/deferred/稍后作答覆盖） | S08-S11、S21、S10 | `src/share/ai/agent-client.ts` | `tests/unit/share/ai/agent-client-ask-user.test.ts`、`tests/unit/share/ai/agent-client.test.ts` |
| T-04 | chat 域校验与视图转换收口：`askUserAnswerRequestSchema`/`chatInterruptRequestSchema`/`deferredAskUserAnswer`/`data-ask-user` 部件（已落契约，补实现细节） | S08-S11 | `src/feature/chat/validation.ts`、`src/feature/chat/domain/chat-messages.ts` | `tests/unit/feature/chat/validation-ask-user.test.ts` |
| T-05 | 实现 `POST /api/chat/ask-user`：会话守卫 → 入参 → 状态挂起 → invocation 匹配 → 答案校验 → cursor → resume → 续流 | S09、S22-S24 | `src/app/api/chat/ask-user/route.ts` | `tests/unit/app/api/chat-ask-user-route.test.ts` |
| T-06 | 实现 `POST /api/chat/interrupt`：非挂起直返；挂起调框架中断并轮询 status；失败归 `ASK_USER_INTERRUPT_FAILED` | S11、S25 | `src/app/api/chat/interrupt/route.ts` | `tests/unit/app/api/chat-ask-user-route.test.ts` |
| T-07 | `POST /api/chat` 接入 `deferredAskUserAnswer` 校验（invocation 处于 deferred/未作答 + 答案有效）并透传 `triggerChat` 写 metadata | S10、S11 | `src/app/api/chat/route.ts` | `tests/unit/app/api/chat-ask-user-route.test.ts`（扩展）+ `tests/unit/app/api/chat.test.ts` |
| T-08 | 实现 `ChatAskUserCard`（题头/说明/选项描述/不渲染 preview/单选其他互斥/多选并存/漏答提示/提交中/已作答只读/待稍后作答/失效态） | S02-S04、S09-S11 | `src/feature/chat/presentation/components/ChatAskUserCard.tsx` | `tests/unit/feature/chat/presentation/components/ChatAskUserCard.test.tsx` |
| T-09 | 线程编排：`ChatMessageItem` 按 `data-ask-user` 渲染、`ChatMessageList`/`ChatThread` 透传回调、`useChatThread` transport 端点切换（ask-user）/答案提交/稍后作答摘要+metadata/发送前中断（失败不发消息保留卡片）/错误提示、移除旧 confirm 回调 | S08-S11、S22-S25 | `ChatMessageItem.tsx`、`ChatMessageList.tsx`、`ChatThread.tsx`、`useChatThread.ts` | 新 `tests/unit/feature/chat/presentation/components/ChatThread.ask-user.test.tsx` + 既有 `ChatThread.test.tsx` 清理 |
| T-10 | 文案：`zh-CN/chat.json` 新增 `askUser` 节点（提交答案/请完成所有题目再提交/已作答/待稍后作答/其他占位/错误文案/稍后作答摘要模板），移除 `confirmCard*` 旧节点 | S02-S04、S09-S11 | `src/share/locales/zh-CN/chat.json` | 组件测试 + `tests/unit/config/api-routes.test.ts` 同步 |
| T-11 | 只读目标端点：日历条目 `GET /api/calendar/entries/[id]`、计划 `GET /api/plans/[id]` 及对应 queries（属主校验，404 归一） | S12、S17 | `src/app/api/calendar/entries/[id]/route.ts`、`src/app/api/plans/[id]/route.ts`、各 `usecases/queries.ts`（或 service） | 新增 `tests/unit/app/api/` 目标读端点测试 + endpoint 轨 |
| T-12 | 实现 `agent-service/tool/delete_guard.py`（确认题生成、意图构造、证据校验矩阵、一次性消费、审计日志） | S12-S20 | `agent-service/tool/delete_guard.py` | `agent-service/tests/test_delete_guard.py` |
| T-13 | 三域删除工具改 `is_state_injected` 流程 + 适配器新增只读目标取数与去 `request_delete_confirm`/`confirm_request_id` + 事件桥仅保留 changed | S12-S20、S21 | `agent-service/tool/server_{calendar,plan,classroom}.py`、`adapters/{calendar,plan,classroom,next_client}.py`、`events/{calendar,plan,classroom}.py` | 改写 `agent-service/tests/test_server_{calendar_write,calendar_audit,plan,plan_audit,classroom}.py`、`test_{calendar,plan,classroom}_event_bridge.py` |
| T-14 | Next 旧确认链路移除：三域 `confirm.ts`、`internal/*/confirm-requests`、`calendar/confirm-delete`、validation 旧 confirm/Delete query schema、service 删除断言与参数、DELETE 路由 query、`confirmCalendarDelete`、`routes.ts` 旧词汇、`error.ts` 旧六码、旧 `*_DELETE_CONFIRM_*` 常量 | S21 | 见 design.md D-09 | `tests/unit/app/api/calendar-confirm-routes.test.ts`、`tests/unit/config/api-routes.test.ts` 清理；新增旧路由缺失断言 |
| T-15 | agent-service 移除 `request_delete_confirm` 与事件桥旧删除确认发布 | S21 | `agent-service/adapters/{calendar,plan,classroom}.py`、`events/*.py`、`tool/server_*.py` | `test_*_event_bridge.py`、`test_server_*` |
| T-16 | 前端旧卡片与旧测试清理：删除 `ChatDeleteConfirmCard.tsx` 与旧 `RoleConfirmCard` 相关确认引用（视组件复用评估）、旧 `chat-calendar-parts`/`chat-plan-parts`/`chat-stream-{calendar,plan,classroom}` 旧确认断言改写、删除 `tests/unit/feature/{calendar,plan}/application/usecases/confirm.test.ts`、改写 `tests/endpoint/{calendar-confirm,plan-confirm,classroom-delete-confirm}.test.ts` 为旧端点不可用/新流程验证、改写 `e2e/{chat-calendar,chat-plan,classroom-ai}.spec.ts` 与 `e2e/helpers/chat.ts` 为 AskUser 卡片桩（含 `classroom/ai-contract.test.ts` 字样清理） | S21 | 见 D-09 | 各改写测试文件 + e2e |
| T-17 | 验证收口：目标单测/组件测试/agent-service pytest/端点测试（真实 PG/Redis，仅限变更相关文件）、类型检查、lint；不跑全量测试、不调真实模型 API、不执行 PR | 全部 | — | 各任务测试靶 |

## 2. 波次编排

| 波次 | 任务 | 目标 | 落点 | 测试靶 | 执行方式 |
| ---- | ---- | ---- | ---- | ------ | -------- |
| W1 | T-01 | AskUser 答案校验与 output 格式化实现 | `src/share/ai/ask-user.ts` | `tests/unit/share/ai/ask-user.test.ts` | 主会话 |
| W1 | T-02 | chat-stream AskUser 挂起/结果映射与旧确认映射移除 | `src/share/ai/chat-stream.ts` | `tests/unit/share/ai/chat-stream-ask-user.test.ts` | 主会话 |
| W1 | T-04 | chat 域校验与视图转换收口 | `src/feature/chat/validation.ts`、`src/feature/chat/domain/chat-messages.ts` | `tests/unit/feature/chat/validation-ask-user.test.ts` | 主会话 |
| W1 | T-08 | 通用 AskUser 卡片组件实现 | `src/feature/chat/presentation/components/ChatAskUserCard.tsx` | `ChatAskUserCard.test.tsx` | 主会话 |
| W1 | T-10 | askUser 文案节点与旧 confirmCard 文案下线 | `src/share/locales/zh-CN/chat.json` | 组件测试 + 路由表测试 | 主会话 |
| W1 | T-12 | 删除确认证据校验模块实现 | `agent-service/tool/delete_guard.py` | `agent-service/tests/test_delete_guard.py` | 主会话 |
| W2 | T-03 | agent-client AskUser 扩展与历史重建 | `src/share/ai/agent-client.ts` | `agent-client-ask-user.test.ts` | 主会话 |
| W2 | T-05 | 活跃答案回传端点实现 | `src/app/api/chat/ask-user/route.ts` | `chat-ask-user-route.test.ts` | 主会话（依赖 T-03） |
| W2 | T-06 | 挂起中断端点实现 | `src/app/api/chat/interrupt/route.ts` | `chat-ask-user-route.test.ts` | 主会话（依赖 T-03） |
| W2 | T-07 | 触发端点接入稍后作答校验与 metadata | `src/app/api/chat/route.ts` | 路由单测扩展 | 主会话（依赖 T-03） |
| W2 | T-11 | 日历/计划只读单资源 GET 端点 | `src/app/api/calendar/entries/[id]/route.ts`、`src/app/api/plans/[id]/route.ts` 及 queries | 目标读端点单测 | 主会话 |
| W3 | T-09 | 消息渲染与线程编排接线（transport 端点切换/发送前中断/稍后作答/错误态） | `ChatMessageItem.tsx`、`ChatMessageList.tsx`、`ChatThread.tsx`、`useChatThread.ts` | `ChatThread.ask-user.test.tsx` + 既有线程测试 | 主会话 |
| W4 | T-13 | 三域删除工具/适配器/事件桥改造 | `agent-service/tool/server_*.py`、`adapters/*.py`、`events/*.py` | agent-service 改写测试 | 主会话 |
| W4 | T-14 | Next 旧确认链路移除 | 见 D-09 | 旧确认测试清理 + 缺失断言 | 主会话 |
| W4 | T-15 | agent-service 旧 request_delete_confirm 移除 | agent-service 三域适配器/工具/事件 | agent-service 事件桥测试 | 主会话（依赖 T-13） |
| W4 | T-16 | 前端旧卡片与旧测试/E2E 清理改写 | 见 D-09 | 各改写测试文件 | 主会话（依赖 T-09/T-14） |
| W5 | T-17 | 收口验证（目标测试、类型检查、lint） | — | 各任务测试靶 | 主会话 |

波次图：W1（T-01/T-02/T-04/T-08/T-10/T-12）→ W2（T-03 → T-05/T-06/T-07，T-11）→ W3（T-09）→ W4（T-14/T-13/T-15 → T-16）→ W5（T-17）。波内主会话串行执行（共享契约/文案/路由落点较多，按硬门禁 4 拿不准即串行）。

编排依据：`src/share/ai/ask-user.ts`、`chat-stream.ts`、`feature/chat/validation.ts`、locale 与组件存在契约/测试共享；agent-client 是端点与线程的前置；旧链路清理必须在新链路（T-02/T-03/T-09/T-10）稳定后再删，避免中间态无法编译；agent-service 的工具改造依赖 delete_guard 与只读目标端点。

### 2.1 计划批准记录

| 版本 | 批准人 | 日期 | 结论 | 修订说明 |
| ---- | ------ | ---- | ---- | -------- |
| 1.0 | 海渝 | 2026-12-23 | 批准 | 用户回复「批准」确认本波次计划 |

## 3. 执行记录

> 只登记偏离计划或触碰设计的动作（设计小修正经确认、设计缺陷回流、波次重排、测试判废）；计划内执行不逐条登记。

| 日期 | 波次 / 任务 | 事件 | 内容与原因 | 关联 |
| ---- | ----------- | ---- | ---------- | ---- |
| 2026-12-23 | 设计步骤 3 | 设计小修正 | `toUiMessages` 对 `data-ask-user` 部件透传（类型收窄所需） | D-06 |
| 2026-12-23 | W4 / T-13 | 设计小修正 | `delete_guard` 增加 `resolve_reply_agent_name`（工具闭包不含 agent 名，按 `AgentState.reply_id` 回溯当前回复 assistant 消息作者） | D-08、design.md 第 6 节 |
| 2026-12-23 | W4 / T-13/T-15 | 测试改写 | 三域旧两段式 confirm 工具/事件桥/审计测试改写为新 AskUser 证据校验流程；新增 `agent-service/tests/conftest.py` 共享证据状态夹具 | T-13、T-15 |
| 2026-12-23 | W4 / T-14/T-16 | 旧链路清理 | 删除三域 `confirm.ts`、旧 confirm 路由、`ChatDeleteConfirmCard` 与无消费者的 `RoleConfirmCard`；旧 endpoint 确认测试替换为 `tests/endpoint/ask-user-target-endpoints.test.ts`（只读目标 GET + 无 query DELETE，6 passed 真实 PG） | D-09、T-14、T-16 |
| 2026-12-23 | W4 / T-16 | 测试改写 | e2e 三域删除用例改写为 AskUser 卡片作答流程（helpers/chat 扩展 ask-user/interrupt 路由桩）；E2E 未执行（需生产构建） | T-16、L-01 |
| 2026-12-23 | W5 / T-17 | 收口验证 | 目标单测/组件 19 文件 182 passed；agent-service 相关 pytest 子集 111 passed；端点测试 6 passed；`pnpm type-check` 通过；`pnpm lint` 通过（6 条既有 warning，0 error）；不跑全量、不调真实模型、不执行 PR/收束 | T-17 |

## 4. 遗留项

| # | 遗留项 | 类别 | 原因 | 去向 |
| - | ------ | ---- | ---- | ---- |
| L-01 | 端点轨已补删除目标只读/无 query 删除测试；E2E AskUser 场景已改写但未执行 | 部分完成 | E2E 需生产构建与浏览器环境，本轮 T-17 未跑 | 开发者验收/收束阶段执行 E2E |
| L-02 | B-01~B-04 实现期待核对项（模型逐字题目、双次调用、ToolResultEndEvent metadata 原样性） | 待运行时确认 | 单测已锁定转换/校验口径；真实模型行为需在线验收，B-04 只读端点视图字段已按 title/name 实现 | 演示验收阶段核对 |
| L-03 | 设计与实现产出未提交（工作区留待提交） | 主动搁置 | plan_and_implement 不擅自提交推送，PR/收束由开发者决定 | 开发者确认后提交，收束走 worktree-pr |

## 5. 收束记录

| 项目 | 结论 |
| ---- | ---- |
| 计划完成度 | T-01~T-17 实现完成（W1~W5 全波次落地），工作区未提交 |
| 收口验证 | 目标单测/组件 182 passed；agent-service pytest 子集 111 passed；端点测试 6 passed；type-check 通过；lint 0 error（6 warning） |
| 设计回流 / 遗留 | 见第 3、4 节（无设计回流；E2E 已改写未执行、B-01~B-04 待运行时验收、产出未提交） |
| 收束日期 | 未收束（未执行 PR/收束，待开发者决定） |