# 实施计划 —— AXY-39 课堂代码 AI 助手

## 1. 头部信息

| 项目 | 内容 |
| ---- | ---- |
| 关联 Proposal | `docs/product/AXY-39-classroom-ai-crud/proposal.md`（version 1.0，status approved） |
| 设计执行人 | Claude（属主窗口 studybuddy-wt-AXY-39） |
| 创建时间 | 2026-12-16 |
| 状态 | 待开发 |

> **生命周期提示**：本文件仅用于编码阶段追踪；编码收束（plan_and_implement 收尾）经开发者确认成果后**删除本文件**，不入提交。

## 2. 复用与新建盘点

### 后端

| 模块 / 数据表 / Service / API | 处置（复用 / 增加字段 / 新建） | 落点路径 | 理由 |
| ----------------------------- | ------------------------------ | -------- | ---- |
| classroom 表 / 运行记录表 / 状态表 | 复用零改 | `src/feature/classroom/infrastructure/db/classroom-schema.ts` | 数据模型零变更；删除级联为 service 事务行为（restrict FK 承载） |
| codes / [codeId] 端点（GET/PUT） | 复用 | `src/app/api/classroom/codes/**` | AI 改写/查询与页面同一校验真源（D-07） |
| `[codeId]/name` 端点 | 新建（壳已落盘） | `src/app/api/classroom/codes/[codeId]/name/route.ts` | D-09 名称端点 |
| `[codeId]` DELETE 方法 | 新建（壳已落盘） | `src/app/api/classroom/codes/[codeId]/route.ts` | 永不裸删（BR-5），confirmRequestId 必填（INV-C） |
| internal confirm-requests 端点 | 新建（壳已落盘） | `src/app/api/internal/classroom/confirm-requests/route.ts` | 复用 plan 两段式模式（D-10），确认标记复用域无关 confirm-delete |
| service.ts rename/delete 用例 | 新建（壳已落盘） | `src/feature/classroom/application/usecases/service.ts` | 唯一冲突归一 / 事务内清指针+删代码+级联删运行记录（D-15） |
| confirm.ts 创建段用例 | 新建（壳已落盘） | `src/feature/classroom/application/usecases/confirm.ts` | 对齐 plan confirm.ts（Redis TTL 当轮） |
| validation.ts 契约 | 小改（已落盘） | `src/feature/classroom/validation.ts` | 追加重命名/确认/删除 query 契约 |
| share/ai 事件契约 | 新建（已落盘） | `src/share/ai/classroom-events.ts`、`error.ts` 追加 | 词汇对齐 plan-events（U-1 已裁决） |
| chat-stream.ts | 小改（待实现） | `src/share/ai/chat-stream.ts` | 新增课堂两类 data part 映射分支 |
| routes.ts | 小改（已落盘） | `src/config/routes.ts` | 新增 classroomCodeName 构造 + internalClassroomConfirmRequests 条目 |
| migrations | 新建（待开发者生成） | `src/db/migrations/` | 工具行种子 6 键（classroom_crud 组）；动前主会话确认归属 |
| python adapters/classroom.py | 新建（已落盘，资源半边全量） | `agent-service/adapters/classroom.py` | 路径/载荷形知识（契约） |
| python server_classroom.py 六工厂 | 新建（壳已落盘） | `agent-service/tool/server_classroom.py` | 形态对齐 server_plan.py |
| python classroom_events.py 桥 | 新建（壳已落盘） | `agent-service/classroom_events.py` | 对齐 plan_events.py |
| registry.py | 小改（已落盘） | `agent-service/tool/registry.py` | 六键登记 |

### 前端

| 组件 / 布局 / 页面 | 处置（复用 / 小改 / 大改 / 新建） | 草稿条目（如有） | 落点路径 | 理由 |
| ------------------ | -------------------------------- | ---------------- | -------- | ---- |
| 页面/路由/AiRail | 复用零改 | 无 | `src/app/(app)/**` | 无新页面（第 1 步确认） |
| code-list / create-code-dialog / draft-editor | 复用零改 | 无 | `src/feature/classroom/presentation/components/**` | 受控源经 store 重取自动呈现 |
| RoleConfirmCard | 复用零改 | 无 | `src/feature/chat/presentation/components/RoleConfirmCard.tsx` | destructive 形态既有 |
| classroom store 三编排 | 新建（壳已落盘） | 无 | `src/feature/classroom/presentation/store.ts` | invalidateAll / onClassroomChanged / flushForAiRound（U-2 a/a/a） |
| requests.ts | 复用零改 | 无 | `src/feature/classroom/requests.ts` | 客户端不直调删除——确认流复用域无关 confirmCalendarDelete + sendMessage 通知（plan 先例） |
| ChatThread.tsx | 小改（接线已落盘） | 无 | `src/feature/chat/presentation/components/ChatThread.tsx` | onData 分支 + 确认卡片 + 发送前 flush（BR-10） |
| chat i18n | 小改（已落盘） | 无 | `src/share/locales/zh-CN/chat.json` | confirmCardClassroom 文案块 |

## 3. 场景与契约映射表

| 场景编号 | 场景描述（基本流 / 备选流 / 异常流） | 后端函数签名 / 文件路径 | 前端组件 / 函数路径 | 对应测试用例路径 |
| -------- | ------------------------------------ | ------------------------ | -------------------- | ------------------ |
| S-1 | 基本流：AI 改写当前打开份 | rename 不涉；update 走 PUT `[codeId]`（既有）+ python `classroom_update` 工厂 @ server_classroom.py | store.onClassroomChanged @ store.ts；ChatThread onData @ ChatThread.tsx | store-ai.test.ts、chat-stream-classroom.test.ts、test_server_classroom.py::C-04 |
| S-2 | 备选流：AI 新建自动打开+指针 | POST codes（既有）+ python `classroom_create` 工厂 | store.onClassroomChanged(created) + putLastOpenedCode 编排 | store-ai.test.ts、chat-stream-classroom.test.ts、test_server_classroom.py::C-03 |
| S-3 | 备选流：AI 重命名 | `renameClassroomCode(userId, codeId, input)` @ service.ts（壳）；PUT name 壳 | store 失效重取列表 | classroom-rename.test.ts、test_server_classroom.py::C-06 |
| S-4 | 备选流：AI 切换语言 | python `classroom_set_language`（读旧内容→新语言覆盖） | 编辑器语言档受控呈现 | test_server_classroom.py::C-05 |
| S-5 | 备选流：删除两段式 | `createClassroomConfirmRequest` @ confirm.ts（壳）+ `deleteClassroomCode(userId, codeId, confirmRequestId)` @ service.ts（壳）+ DELETE 壳 + internal confirm 壳 | ChatThread 确认卡片（RoleConfirmCard + confirmCalendarDelete + sendMessage） | classroom-delete-confirm.test.ts、test_server_classroom.py::C-08/C-09、test_classroom_event_bridge.py::B-03 |
| S-6 | 备选流：失败回复、页面不变 | 统一接口校验真源拒绝 + python 错误块 | store 失败不改页面态 | test_server_classroom.py::C-07、classroom-rename/delete 失败路径 |
| S-7 | 备选流：工具组停用 | 种子迁移 6 键（classroom_crud）+ 装配直查（既有） | 管理端组粒度既有 | tests/migrations/classroom-tools.test.ts + 既有 admin-tool-groups.test.ts 泛化用例 |
| S-8 | 备选流：非打开份静默修改（C-4） | 同 S-1/S-3 写通道 | store 不切选中份（同 store-ai 编排覆盖） | store-ai.test.ts（updated-dirty/deleted 用例旁证） |
| S-9 | 备选流：定位歧义追问（D-14） | LLM 行为，工具层不设靶（AXY-41 同口径） | — | 不适用（理由：歧义消解在对话轮内，无稳定契约面） |
| E-1 | 越权 NOT_FOUND 归一 | service userId 作用域（既有模式） | — | classroom-rename/delete 越权直证带库内回读 |
| E-2 | 名称校验/重名 | renameClassroomCode 唯一冲突归一域码 | — | classroom-rename.test.ts 重名/空串例 |
| E-3/E-4 | 内容/语言校验 | PUT 既有 zod 真源 | — | 既有 endpoint 靶 + ai-contract 边界 |
| E-5 | 服务异常 | python InternalApiError 错误块 | — | test_server_classroom.py::C-07 |
| E-6/E-7 | 确认失效/未确认直拒 | deleteClassroomCode 确认标记校验（BR-5/6） | 卡片失效文案（既有 confirmCard.expired） | classroom-delete-confirm.test.ts 对应例 |

> 场景表逐行对应，反查无孤儿场景、无孤儿测试（S-9 不适用已注明理由）。

## 4. 接口契约与数据模型变更

| 契约 / 模型文件路径 | 变更类型（新建 / 修改） | 变更摘要 | 迁移状态 |
| -------------------- | ------------------------ | -------- | -------- |
| `src/feature/classroom/validation.ts` | 修改 | 追加 renameClassroomCodeInputSchema、classroomConfirmRequestCreate/ViewSchema、classroomDeleteQuerySchema（confirmRequestId 必填） | 不涉迁移 |
| `src/share/ai/classroom-events.ts` | 新建 | classroom_changed / classroom_delete_confirm_requested 事件、part、动作四词汇、两载荷 schema | 不涉迁移 |
| `src/share/ai/error.ts` | 修改 | 追加 CLASSROOM_CONFIRM_MISSING(404)/CLASSROOM_CONFIRM_REQUIRED(409) | 不涉迁移 |
| `src/config/routes.ts` | 修改 | apiClassroomCodeName 构造 + internalClassroomConfirmRequests 条目 | 不涉迁移 |
| `src/db/migrations/<待生成>` | 新建 | tool 行种子 6 键（classroom_crud 组，默认启用，ownerId system）；**禁手改，经 drizzle-kit 生成后入库评审**；生成前经主会话确认属主归属 | 未执行（由开发者执行） |
| `agent-service/adapters/classroom.py` | 新建 | 课堂代码端点路径/载荷形知识（next_client 通用形） | 不涉迁移 |
| python 侧事件契约 | 新建 | classroom_events.py 常量与键集合（与 classroom-events.ts 逐字对齐） | 不涉迁移 |

> 业务语义项均经开发者确认（U-1/U-2 于场景门裁决）；无「建议，待确认」项。

## 5. TDD 脚手架状态确认（Checklist）

- [x] 测试用例已全部落盘且运行呈全红（失败原因均为实现缺失；35 红：store 6 + chat-stream 7 + endpoint 9 + python 12 + 种子迁移 1；store 2 例负语义用例红不可构造——flush 不脏跳过 / 失败不阻塞，绿后生效，已登记）
- [x] 编译 / 类型检查通过（`next typegen && tsc --noEmit` 绿；lint 0 错误、0 新增警告）
- [x] 业务逻辑为空：方法壳留空或占位抛错（python 工厂/桥 NotImplementedError；TS 用例 throw NOT_IMPLEMENTED；store 三编排 TODO 壳），无越权实现
- [x] 前端项目可编译渲染（无新页面，既有页面不受影响）
- [x] 前后端契约一致（事件词汇两侧逐字对齐测试 B-01/C-01 锚定；请求层零新增）
- [x] 覆盖度经开发者确认（日期：2026-12-16，第 5 步暂停门批准）

## 6. 开发任务拆解（Checklist）

> 供开发人员编码阶段（plan_and_implement）打勾；任务粒度以「让一组测试靶由红变绿」为单位。

### 后端（补全逻辑，让测试全绿）

- [ ] 任务 B1：补全 `renameClassroomCode`（归属校验→唯一预检+库唯一约束兜底→返回列表项形态视图），使 classroom-rename.test.ts 3 红转绿
- [ ] 任务 B2：补全 `createClassroomConfirmRequest`（归属校验→Redis `confirm-delete:{userId}:{requestId}` TTL 当轮→视图含 codeName），使 delete-confirm 创建段用例转绿
- [ ] 任务 B3：补全 `deleteClassroomCode`（确认标记校验 MISSING/REQUIRED→事务内清指针+删代码+级联删运行记录），使 delete-confirm 全链/拒绝例转绿
- [ ] 任务 B4：补全 python 六工具工厂（对齐 server_plan.py 形态；query/list+code 两读、update 读档位后覆盖、set_language 读旧内容→新语言覆盖、delete 两段式），使 test_server_classroom.py C-02~C-09 转绿
- [ ] 任务 B5：补全 `ClassroomEventBridgeMiddleware.on_acting`（对齐 plan_events 透传+逐键发布），使 test_classroom_event_bridge.py B-02~B-05 转绿
- [ ] 任务 B6：生成工具行种子迁移（drizzle-kit，经开发者执行），使 tests/migrations/classroom-tools.test.ts 转绿；同步 API_ROUTES 锁/种子相关锁测试（已同步）
- [ ] 任务 B7：chat-stream.ts 新增课堂两类 data part 映射分支（transient 变更 / 非_transient 确认卡片，id=requestId），使 chat-stream-classroom.test.ts 7 红转绿
- [ ] 任务 B8：补全 store 三编排（invalidateAll 重取保持选中；onClassroomChanged created 自动打开+指针/deleted 回落/updated 即时呈现+dirty 保护；flushForAiRound best-effort），使 store-ai.test.ts 6 红转绿

### 前端（完善细节，对接契约）

- [ ] 任务 F1：核对 ChatThread 接线（onData 分支/确认卡片/发送前 flush）与 i18n 文案呈现，e2e 靶登记：同屏新建自动打开、改写即时呈现、删除确认两分支旅程（LLM mock）
- [ ] 任务 F2：收口验证选靶回归（classroom/plan/calendar AI 域既有测试）+ lint:circular（追加型 barrel 若有）

### 资源纪律（编码期硬约束）

- [ ] `src/db/migrations/` 生成前经主会话确认属主归属（HANDOFF 纪律）
- [ ] 禁跑全量测试（选靶口径见 6.1）；禁真实模型 API；AI SDK/AgentScope/Drizzle/Next.js 代码以实装文档为准（对应技能先加载）

## 7. 开发者确认记录

| 轮次 | 日期 | 确认人 | 结论（确认 / 驳回 + 原因） |
| ---- | ---- | ------ | --------------------------- |
| 1 | 2026-12-16 | 海渝 | （待第 9 步暂停门确认） |
