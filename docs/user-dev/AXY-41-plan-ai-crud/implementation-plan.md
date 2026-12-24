# 实施计划 —— AXY-41 计划 AI 助手增删改

## 1. 头部信息

| 项目 | 内容 |
| ---- | ---- |
| 关联 Proposal | `docs/product/AXY-41-plan-ai-crud/proposal.md`（version 1.0，status approved） |
| 设计执行人 | 属主窗口（Claude，AXY-41 树） |
| 创建时间 | 2026-12-14 |
| 状态 | 待开发 |

> **生命周期提示**：本文件仅用于编码阶段追踪；编码收束（plan_and_implement 收尾）经开发者确认成果后**删除本文件**，不入提交。

## 2. 复用与新建盘点

### 后端

| 模块 / 数据表 / Service / API | 处置（复用 / 增加字段 / 新建） | 落点路径 | 理由 |
| ----------------------------- | ------------------------------ | -------- | ---- |
| plan service 六用例 | 复用（deletePlan 增量可选确认参数） | `src/feature/plan/application/usecases/service.ts` | AI 经统一接口走同端点同守卫，BR-2/3 同一校验真源 |
| calendar createEntry（planId/orderValue 通道） | 复用 | `src/app/api/calendar/entries/route.ts` | AC-2 计划内新建既有写路径 |
| confirm 标记链路（confirm-delete 端点 + Redis 键词汇） | 复用 | `src/app/api/calendar/confirm-delete/route.ts` | requestId 域无关，键同词汇即通用（U-1 裁决 a） |
| 计划确认 usecase | 新建（骨架已落，实现待补） | `src/feature/plan/application/usecases/confirm.ts` | 计划域创建段/执行段断言 |
| internal plan confirm-requests 端点 | 新建（骨架已落） | `src/app/api/internal/plan/confirm-requests/route.ts` | 对齐日历域同名端点守卫形态 |
| API_ROUTES 词条 | 修改（+1，归属已确认） | `src/config/routes.ts` | internalPlanConfirmRequests 登记字母序位 |
| 数据模型 | 零表零列变更 | — | 5.8 数据字典：无新增持久化字段 |
| 工具行种子迁移 | 新建迁移 | `src/db/migrations/`（经 `npm run db:generate` 生成） | 六工具行 + toolGroupKey 计划组键；动前经主会话确认归属（AXY-38 在途），迁移由开发者执行 |
| python 计划适配器 | 新建（骨架已落，实现待补） | `agent-service/adapters/plan.py` | 统一接口四通道既有（next_client 复用） |
| python 七工具工厂 | 新建（骨架已落，实现待补；registry 登记随实现） | `agent-service/tool/server_plan.py`、`agent-service/tool/registry.py` | 形态对齐 server_calendar；registry 登记 7 key 留实现波次（保 P-01 红） |
| python 计划事件桥 | 新建（骨架已落，实现待补） | `agent-service/plan_events.py` | 形态对齐 calendar_events |

### 前端

| 组件 / 布局 / 页面 | 处置（复用 / 小改 / 大改 / 新建） | 草稿条目（如有） | 落点路径 | 理由 |
| ------------------ | -------------------------------- | ---------------- | -------- | ---- |
| 页面与路由 | 复用（零新增零修改） | 无 | — | ChatRail 全局壳同屏、计划页零改造 |
| ChatThread 事件消费接线 | 小改（实现期） | role-confirm-card | `src/feature/chat/presentation/components/ChatThread.tsx` | 消费 data-plan-* 两类 part：卡片渲染 + 变更→plan store 失效 |
| chat-stream 事件映射 | 小改（实现期） | 无 | `src/share/ai/chat-stream.ts` | 新增计划域两事件分支（对齐日历分支结构） |
| RoleConfirmCard 计划变体 | 小改（实现期） | role-confirm-card | `src/feature/chat/presentation/components/RoleConfirmCard.tsx` | 同形态复用（第 1 步确认），目标词汇/文案扩展 |
| plan store 失效入口 | 小改（骨架已落，实现待补） | 无 | `src/feature/plan/presentation/store.ts` | invalidateAll 多读域编排 |
| requests 层 | 复用（零新增） | 无 | — | 确认标记复用 confirmCalendarDelete（域无关端点） |

## 3. 场景与契约映射表

| 场景编号 | 场景描述（基本流 / 备选流 / 异常流） | 后端函数签名 / 文件路径 | 前端组件 / 函数路径 | 对应测试用例路径 |
| -------- | ------------------------------------ | ------------------------ | -------------------- | ------------------ |
| S-01 | 基本流：AI 创建计划，同屏即时呈现 | `createPlan`（既有）；事件词汇 `plan_changed` @ `src/share/ai/plan-events.ts`；python `create_plan_create_tool` @ `tool/server_plan.py` | ChatThread onData→plan 失效 @ `ChatThread.tsx`；chat-stream 映射 @ `chat-stream.ts` | `tests/unit/share/ai/chat-stream-plan.test.ts`、`tests/unit/feature/chat/presentation/components/chat-plan-parts.test.tsx`、`agent-service/tests/test_server_plan.py`（P-03） |
| S-02 | 备选流：AI 计划内新建日程（完整字段） | 既有 POST /api/calendar/entries（planId 通道）；python `create_plan_create_entry_tool` | 同 S-01 消费面 | `agent-service/tests/test_server_plan.py`（P-04/P-02b） |
| S-03 | 备选流：AI 收纳日程进计划 | 既有 POST /api/plans/\{id\}/entries；python `create_plan_collect_tool` | 同 S-01 消费面 | `agent-service/tests/test_server_plan.py`（P-05）；页面通道真值由既有 `tests/endpoint/plan-entries.test.ts` 覆盖 |
| S-04 | 备选流：AI 重命名计划 | 既有 PUT /api/plans/\{id\}；python `create_plan_rename_tool` | 同 S-01 消费面 | `agent-service/tests/test_server_plan.py`（P-06） |
| S-05 | 备选流：AI 移出日程出计划 | 既有 DELETE /api/plans/\{id\}/entries/\{entryId\}；python `create_plan_remove_tool` | 同 S-01 消费面 | `agent-service/tests/test_server_plan.py`（P-07） |
| S-06 | 备选流：删除发起段（零写副作用） | `createPlanConfirmRequest(userId, planId)` @ `src/feature/plan/application/usecases/confirm.ts`；route @ `src/app/api/internal/plan/confirm-requests/route.ts`；python `create_plan_delete_tool` 发起段 | 卡片 part 渲染 @ `ChatThread.tsx` + `RoleConfirmCard.tsx` | `tests/unit/feature/plan/application/usecases/confirm.test.ts`、`tests/endpoint/plan-confirm.test.ts`（创建段/越权）、`agent-service/tests/test_server_plan.py`（P-09）、chat-plan-parts（渲染臂） |
| S-07 | 备选流：确认→执行段删除（日程保留） | `deletePlan(userId, planId, {confirmRequestId})` @ `service.ts` + `assertPlanDeleteConfirmed` @ `confirm.ts`；python 执行段 | 确认点击→标记 + sendMessage @ `ChatThread.tsx` | `tests/endpoint/plan-confirm.test.ts`（全链双断言）、`agent-service/tests/test_server_plan.py`（P-10）、chat-plan-parts（确认臂） |
| S-08 | 异常流：取消→不删除 | 零写路径（前端仅 sendMessage） | 取消臂 @ `ChatThread.tsx` | chat-plan-parts（取消臂） |
| S-09 | 异常流：刷新→卡片失效不可操作 | `assertPlanDeleteConfirmed` 缺失臂 @ `confirm.ts` | 卡片失效态复用 RoleConfirmCard 既有机制 | `tests/endpoint/plan-confirm.test.ts`（缺失 404）、confirm.test.ts（missing 臂）、chat-plan-parts（标记失败臂） |
| S-10 | 支撑流：查询三类读 | 既有 GET 三端点；python `create_plan_query_tool` | 不适用（只读无同屏变更） | `agent-service/tests/test_server_plan.py`（P-02/P-02b） |
| S-11 | 异常流：参数校验拒绝 | 校验真源既有（plan/calendar validation）；python 错误块 | 不适用（页面不变） | `agent-service/tests/test_server_plan.py`（P-08）；端点侧由既有端点靶覆盖 |
| S-12 | 异常流：不存在/非本人/换绑 | 归一 NOT_FOUND 既有 + 越权直证 | 不适用 | `tests/endpoint/plan-confirm.test.ts`（创建段越权/标记越权）；换绑由既有靶覆盖 |
| S-13 | 异常流：服务异常 | 统一接口错误码既有；python 错误块 | 不适用 | `agent-service/tests/test_server_plan.py`（P-08） |
| S-14 | 异常流：未确认执行删除 | `assertPlanDeleteConfirmed` pending 臂 | 不适用 | `tests/endpoint/plan-confirm.test.ts`（pending 409 零副作用双断言）、confirm.test.ts（pending 臂） |
| S-15 | 配置流：工具组整体启停 | 种子迁移（六工具行 + 组键）+ python registry 登记 | 管理端零改造（组粒度既有） | 既有 `tests/endpoint/admin-tool-groups.test.ts`、`tests/endpoint/internal-tool-assembly.test.ts`、`tests/unit/app/api/admin-tool-groups.test.ts` 真值覆盖；API_ROUTES 列集锁同步更新 |

> 场景表逐行对应，反查无孤儿场景、无孤儿测试。

## 4. 接口契约与数据模型变更

| 契约 / 模型文件路径 | 变更类型（新建 / 修改） | 变更摘要 | 迁移状态 |
| -------------------- | ------------------------ | -------- | -------- |
| `src/share/ai/plan-events.ts` | 新建 | PLAN_CHANGED_EVENT/PLAN_DELETE_CONFIRM_EVENT、PART 名、planChangedDataSchema（action 五值/planId/entryId 可空）、planDeleteConfirmDataSchema | 无迁移 |
| `src/share/ai/error.ts` | 修改 | +PLAN_CONFIRM_MISSING(404)/PLAN_CONFIRM_REQUIRED(409) | 无迁移 |
| `src/feature/plan/validation.ts` | 修改 | +planConfirmRequestCreateSchema/planConfirmRequestViewSchema/planDeleteQuerySchema | 无迁移 |
| `src/config/routes.ts` | 修改 | +internalPlanConfirmRequests 词条（归属已确认 2026-12-14） | 无迁移 |
| `src/db/migrations/<种子迁移>` | 新建 | 六条 internal 工具行种子（toolGroupKey=计划组键） | 未生成未执行（动前经主会话确认归属；`npm run db:generate` 由开发者执行） |
| python 侧契约 | 新建 | plan_events.py 事件名常量（与 Next 逐字对齐）；server_plan.py 七工厂闭包签名（LLM 工具 schema） | 无迁移 |

> 校验规则中的业务语义项已经开发者确认（proposal D-01~D-10）；无纯技术默认值待确认项。

## 5. TDD 脚手架状态确认（Checklist）

- [x] 测试用例已全部落盘且运行呈全红（TS 单测 20/20、接口 6/6、python 23 红；失败原因均为实现缺失，无编译错误型红残留；唯一绿例 `test_b01` 为契约符合性测试，断言对象为第 4 步已落盘契约常量，非行为靶，登记保留）
- [x] 编译 / 类型检查通过（后端与前端骨架自洽，`npm run type-check` 通过）
- [x] 业务逻辑为空：方法壳留空或占位抛错（TODO(AXY-41) / NotImplementedError），无越权实现
- [x] 前端项目可编译渲染（零新增页面/组件，既有渲染面不受影响）
- [x] 前后端契约一致（plan-events.ts 与 plan_events.py 常量逐字对齐，测试两侧钉住；请求层零新增复用 confirmCalendarDelete）
- [x] 覆盖度经开发者确认（日期：2026-12-14）

## 6. 开发任务拆解（Checklist）

> 供开发人员编码阶段（plan_and_implement）打勾；任务粒度以「让一组测试靶由红变绿」为单位。

### 后端（补全逻辑，让测试全绿）

- [ ] T1 计划确认 usecase：补全 `createPlanConfirmRequest`/`assertPlanDeleteConfirmed`（Redis 键词汇同款、TTL、AI_ERROR 码），使 `tests/unit/feature/plan/application/usecases/confirm.test.ts` 与 `tests/endpoint/plan-confirm.test.ts` 由红变绿
- [ ] T2 plan store invalidateAll：多读域并行重取编排（plans 恒取/scope 锚点/候选已装载），使 `tests/unit/feature/plan/presentation/store-invalidate.test.ts` 由红变绿
- [ ] T3 python 七工具实现 + adapters/plan.py 十函数补全 + registry 登记 7 key（组键对齐种子迁移），使 `agent-service/tests/test_server_plan.py` 由红变绿
- [ ] T4 python 计划事件桥 on_acting 实现（metadata→会话事件流发布，形态对齐 calendar_events），使 `agent-service/tests/test_plan_event_bridge.py` 由红变绿
- [ ] T5 python 审计留痕（EV-01~05 成功写/失败臂日志含 planId/entryId/user_id/session_id），使 `agent-service/tests/test_server_plan_audit.py` 由红变绿
- [ ] T6 工具行种子迁移生成（`npm run db:generate`，动 `src/db/migrations/` 前经主会话确认归属）+ API_ROUTES 列集锁/schema 锁同步更新（S-15 装配真值经既有靶覆盖）

### 前端（完善细节，对接契约）

- [ ] T7 chat-stream 计划事件映射分支（变更 transient/卡片非 transient），使 `tests/unit/share/ai/chat-stream-plan.test.ts` 由红变绿
- [ ] T8 ChatThread 消费接线（卡片 part→RoleConfirmCard 计划变体 + 确认/取消回调 + onData→plan store invalidateAll）+ RoleConfirmCard 计划变体，使 `tests/unit/feature/chat/presentation/components/chat-plan-parts.test.tsx` 由红变绿
- [ ] T9 e2e 同屏旅程（LLM mock：创建/收纳/删除确认两分支，断言计划视图无需刷新变化）——按 e2e 测试纪律选靶落新靶

### 纪律提示

- 落地波次涉及 Drizzle 种子迁移与 python 实装：先加载 `drizzle`/`agentscope-skill` 技能，禁凭记忆书写。
- `src/db/migrations/` 属主确认（T6 前置）已由主会话裁决 routes.ts 同波归属（2026-12-14），迁移生成前再次核对 AXY-38 状态。
- 变异预验（提交前）：变更串跑 Stryker break ≥70。

## 7. 开发者确认记录

| 轮次 | 日期 | 确认人 | 结论（确认 / 驳回 + 原因） |
| ---- | ---- | ------ | --------------------------- |
| — | — | — | — |
