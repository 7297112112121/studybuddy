# 实施计划 —— AXY-40 日程与计划

## 1. 头部信息

| 项目 | 内容 |
| ---- | ---- |
| 关联 Proposal | `docs/product/AXY-40-schedule-and-plan/proposal.md`（version 1.0，status approved） |
| 设计执行人 | Claude（属主窗口，分支 feat/AXY-40-schedule-and-plan） |
| 创建时间 | 2026-12-13 |
| 状态 | 待开发 |

> **生命周期提示**：本文件仅用于编码阶段追踪；编码收束（plan_and_implement 收尾）经开发者确认成果后**删除本文件**，不入提交。

## 2. 复用与新建盘点

### 后端

| 模块 / 数据表 / Service / API | 处置 | 落点路径 | 理由 |
| ----------------------------- | ---- | -------- | ---- |
| plan 表 | 新建 | src/feature/plan/infrastructure/db/plan-schema.ts | 计划聚合真源；跨聚合无 FK（只存引用） |
| calendar_entry 增列 | 增加字段 | src/feature/calendar/infrastructure/db/calendar-schema.ts | planId（归属引用）与 orderValue（定序值）可空列 + 复合索引 |
| 计划 service / 读路径 | 新建（壳） | src/feature/plan/application/usecases/service.ts | createPlan/renamePlan/deletePlan/collectEntry/removeEntry/listPlans/listPlanEntries |
| 计划线性视图纯函数 | 新建（壳） | src/feature/plan/domain/linear.ts | sortPlanEntries（BR-6/8）与 derivePlanRange（BR-5），纯函数零桩直测 |
| 计划端点 | 新建（壳） | src/app/api/plans/route.ts、src/app/api/plans/[id]/route.ts、src/app/api/plans/[id]/entries/route.ts、src/app/api/plans/[id]/entries/[entryId]/route.ts | 契约切面四壳 |
| 日历读端点扩展 | 修改 | src/app/api/calendar/entries/route.ts | scope=unplanned 第三变体（收纳候选） |
| 日历写端点契约 | 修改 | src/feature/calendar/validation.ts、src/app/api/calendar/entries/route.ts、src/app/api/calendar/entries/[id]/route.ts、calendar service/queries | POST 携 planId/orderValue；PUT 剥除 planId（堵换绑）；listUnplannedEntries 壳 |
| 既有复用 | 复用 | contract 切面、API_ROUTES 词汇、API_ERROR/ApiError、auth 会话守卫 | 零改动 |

### 前端

| 组件 / 布局 / 页面 | 处置 | 草稿条目 | 落点路径 | 理由 |
| ------------------ | ---- | -------- | -------- | ---- |
| 计划视图组合层 | 新建 | 无（对齐 layout 草稿 4 区） | src/feature/plan/presentation/components/PlanView.tsx | 订阅 plan store，装配切换器/区间头/时间轴/弹层 |
| 计划切换器 | 新建 | plan-switcher | src/feature/plan/presentation/components/PlanSwitcherBar.tsx | 胶囊条 + 行内重命名 + 删除二次确认 |
| 计划成员条目卡 | 新建 | plan-entry-card | src/feature/plan/presentation/components/PlanEntryCard.tsx | 三段纵列卡 320px，未定时间徽标 |
| 收纳日程弹层 | 新建 | collect-entry-modal | src/feature/plan/presentation/components/CollectEntryModal.tsx | 600px 模态单选收纳 |
| /calendar 页 | 大改 | schedule-and-plan-page-layout | src/feature/calendar/presentation/components/CalendarPageClient.tsx | 增视图切换段（日历视图⇄计划视图），日历视图区结构原样 |
| 请求层 | 新建 | 无 | src/feature/plan/requests.ts | 端点词汇单一来源，requestContractResult 组装 |
| 状态管理 | 新建（壳） | 无 | src/feature/plan/presentation/store.ts | zustand 双读域 + 收纳候选读域；写后失效联动 calendar store |
| i18n | 新建 | 无 | src/share/locales/zh-CN/plan.json（request.ts 已注册） | plan 命名空间；calendar.json 追加 viewToggle |

## 3. 场景与契约映射表

| 场景编号 | 场景描述 | 后端签名 / 路径 | 前端组件 / 函数路径 | 测试用例路径 |
| -------- | -------- | ---------------- | -------------------- | -------------- |
| S-01 | 基本流：新建计划（名称 1~50 字） | createPlan @ plan/service.ts | PlanSwitcherBar onCreate→store.createPlan @ store.ts | tests/endpoint/plan-endpoints.test.ts、tests/unit/feature/plan/application/usecases/service.test.ts |
| S-02 | 备选流：名称非法拒绝（空/51 字） | planCreateInputSchema @ plan/validation.ts | 表单错误文案 plan.error.* | tests/endpoint/plan-endpoints.test.ts、tests/unit/feature/plan/validation.test.ts |
| S-03 | 基本流：名下计划列表（仅属主） | listPlans @ plan/service.ts | PlanSwitcherBar @ PlanSwitcherBar.tsx | plan-endpoints、service.test、PlanSwitcherBar.test |
| S-04 | 基本流：计划内新建日程直接落归属 | createEntry（planId/orderValue）@ calendar/service.ts | 日历侧既有表单通道 | tests/endpoint/calendar-plan-bridge.test.ts |
| S-05 | 基本流：重命名计划 | renamePlan @ plan/service.ts | PlanSwitcherBar 行内重命名→store.renamePlan | plan-endpoints、service.test、PlanSwitcherBar.test、PlanView.test |
| S-06 | 基本流：收纳无计划日程（单选） | collectEntry @ plan/service.ts | CollectEntryModal→store.collectEntry | tests/endpoint/plan-entries.test.ts、service.test、CollectEntryModal.test、PlanView.test、store.test |
| S-07 | 备选流：候选空/加载中/他人候选不可见 | listUnplannedEntries @ calendar/queries.ts | CollectEntryModal 扩展态 | plan-entries、calendar-plan-bridge、queries-unplanned.test、CollectEntryModal.test |
| S-08 | 基本流：移出计划（归属置空条目保留） | removeEntry @ plan/service.ts | PlanEntryCard→store.removePlanEntry | plan-entries、service.test、PlanEntryCard.test、PlanView.test |
| S-09 | 基本流：删除计划（日程保留归属置空，事务） | deletePlan @ plan/service.ts（事务） | PlanSwitcherBar 删除确认→store.deletePlan | plan-endpoints、service.test、PlanSwitcherBar.test |
| S-10 | 异常流：非属主操作归一 NOT_FOUND | 各 service 守卫 | 无（服务端防线） | plan-endpoints、plan-entries（越权直证带库内回读） |
| S-11 | 基本流：线性视图读（派生区间 + 排序定型） | listPlanEntries + sortPlanEntries/derivePlanRange @ plan/domain/linear.ts | PlanView 载荷头 + 时间轴 | plan-entries、domain.test、PlanView.test |
| S-12 | 备选流：换绑拒绝（BR-2 不可区分） | collectEntry 归属守卫 | 无 | plan-entries、service.test、calendar-plan-bridge（PUT 剥除） |
| S-13 | 备选流：移出进行中防重复触发 | 无（前端态） | PlanEntryCard removing | PlanEntryCard.test |
| S-14 | 备选流：无时间日程自动定序（区段最大 + 1） | collectEntry @ plan/service.ts | 无 | plan-entries、service.test |

## 4. 接口契约与数据模型变更

| 契约 / 模型文件路径 | 变更类型 | 变更摘要 | 迁移状态 |
| -------------------- | -------- | -------- | -------- |
| src/feature/plan/infrastructure/db/plan-schema.ts | 新建 | plan 表（id/userId/name/createdAt/updatedAt + plan_user 索引，无 FK） | 未执行（由开发者执行） |
| src/feature/calendar/infrastructure/db/calendar-schema.ts | 修改 | 增 planId/orderValue 可空列 + calendar_entry_user_plan 复合索引 | 未执行（由开发者执行） |
| src/db/schema.ts | 修改 | barrel 追加 plan-schema 导出 | — |
| src/feature/plan/validation.ts | 新建 | 计划名称规则/视图契约/收纳入参；响应复验组合 | — |
| src/feature/calendar/validation.ts | 修改 | 查询契约第三变体 scope=unplanned；写契约分形（create 含 planId/orderValue、update 剥除 planId） | — |
| src/config/routes.ts | 修改 | API_ROUTES.plans + apiPlan/apiPlanEntries/apiPlanEntry 动态词汇 | — |

> 技术默认值标注：无。计划名称上限 50 字沿用条目标题口径（proposal 已裁决）。

## 5. TDD 脚手架状态确认（Checklist）

- [x] 测试用例已全部落盘且运行呈预期红（失败原因均为实现缺失；单元轨 31 红 + 锁定绿，接口轨 21 红，无编译错误型红残留）
- [x] 编译 / 类型检查通过（tsc 干净；仅存量 LayoutProps 既有错误与本故事无关）
- [x] 业务逻辑为空：方法壳留空或占位抛错，无越权实现（纯展示组件的回调上抛与本地薄瞬态除外，见下「绿态说明」）
- [x] 前端项目可编译渲染（骨架可跑；lint:circular 无循环依赖）
- [x] 前后端契约一致（请求层 schema 与后端 validation 同源）
- [ ] 覆盖度经开发者确认（日期：待确认）

**绿态说明（开发者须知）**：三件纯展示组件（PlanSwitcherBar/PlanEntryCard/CollectEntryModal）与 PlanView 的呈现/薄瞬态用例呈绿——组件骨架即满足其断言（结构 + 回调上抛 + 本地开合态），属设计预期；业务红靶为 domain(13)/service(12)/store(6)/PlanView 编排接线(2)/接口轨(21)/迁移查证（未运行，迁移应用前必红）。

## 6. 开发任务拆解（Checklist）

### 后端（补全逻辑，让测试全绿）

- [ ] 补全 sortPlanEntries/derivePlanRange，使 tests/unit/feature/plan/domain.test.ts 由红变绿
- [ ] 补全 plan service 七函数（含 deletePlan 事务、collectEntry 守卫链与自动定序），使 tests/unit/feature/plan/application/usecases/service.test.ts 由红变绿
- [ ] 补全 listUnplannedEntries 与 calendar service 的 planId/orderValue 落库，使 queries-unplanned.test 与 calendar-plan-bridge.test 由红变绿
- [ ] 开发者执行 npm run db:generate / db:migrate 后，迁移查证 tests/migrations/plan.test.ts 转绿，接口轨 plan-endpoints/plan-entries 全绿
- [ ] tests/migrations/calendar.test.ts 列集断言同步为 11 列（经开发者确认）

### 前端（完善细节，对接契约）

- [ ] 补全 plan store 编排（竞态守卫、失败落态、写后失效联动 calendar invalidateAll），使 tests/unit/feature/plan/presentation/store.test.ts 由红变绿
- [ ] 接线 PlanView 编排（onCreate/onRename/onDelete/onRemove → store 动作），使 PlanView.test 剩余 2 红转绿
- [ ] PlanSwitcherBar 新建计划名称输入流（store.createPlan 对接，无测试靶，随波次补）
- [ ] 新文件 prettier 格式化 + lint（提交前）

### 横切

- [ ] API_ROUTES 列集锁、schema 锁测试已同步（api-routes.test.ts 已同步；getTableConfig 锁不存在，无动作）

## 7. 开发者确认记录

| 轮次 | 日期 | 确认人 | 结论 |
| ---- | ---- | ------ | ---- |
| 1 | 2026-12-13 | 海渝 | 确认（覆盖度门与绿态说明均接受） |
