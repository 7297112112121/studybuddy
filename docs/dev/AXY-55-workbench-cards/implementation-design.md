# 核心实现设计方案: AXY-55 可定制工作台卡片

> 来源: `docs/product/AXY-55-workbench-cards/proposal.md`(v1.0 approved)与附录;本方案经门二确认后落盘,随第 8 步设计产出提交。

## 1. 数据流向

### 1.1 布局读路径

`/workbench` 薄壳挂载 `WorkbenchScreen`(组合层)→ `useWorkbenchScreen` 调 `workbench store.hydrateLayout()` → `GET /api/workbench/layout` → `withSessionApiContract`(会话 userId)→ 用例 `loadWorkbenchLayout(userId)` 查 `workbench_layout` → 无记录返回默认 `[今日安排, 最近课堂, 推荐练习]`,有记录返回保存列表 → 响应复验 → store 落 `layout` → 页面渲染卡片壳。

布局读取不依赖任何卡片数据;入口失败呈整屏失败态可重试。

### 1.2 卡片读路径(各自独立)

布局就绪后,`useWorkbenchScreen` 按当前布局触发各卡读取;每次工作台屏挂载(含从我的课堂返回)都按当前布局重新读取,确保 AC-3 跟随「上次打开代码」。

- **今日安排**:取今天所在周锚点(`weekStartFor(today)`)→ 复用日历域 `fetchCalendarEntries(weekStart)`(原 `GET /api/calendar/entries?week=`)→ store 暂存条目与今天日期 → 组合层用既有 `selectTodaysSchedule(entries, today)` 派生当天被覆盖且带时间的条目 → 卡片展示标题与时间。
- **最近课堂**:复用课堂域 `fetchClassroomCodes()`(原 `GET /api/classroom/codes`)→ 得 `items + lastOpenedCodeId` → 指针在列表中则取对应项,否则取首项 → 只取名称与语言,不拉代码内容、不写上次打开指针。
- **推荐练习**:工作台 store 调题库域新读函数 `fetchRecommendedPractice()` → `GET /api/bank/recommended` → 题库用例 `loadRecommendedPractice(userId)` 查本人 `bank_question` 按 `createdAt` 最新一条(并列按科目、章节名升序)所在科目/章节 → 视图或空 → 卡片展示科目/章节与开始练习入口;空走空态。

### 1.3 布局写路径

用户点击添加/移除/上移/下移 → `useWorkbenchScreen` 回调 → `store.addCard/removeCard/moveCard` → store 立即更新本地 `layout`(即时生效)→ 编排 `saveWorkbenchLayout(next)` → `PUT /api/workbench/layout`(整表覆盖当前有序列表) → 契约切面校验 → 用例 `saveWorkbenchLayout(userId, input)` upsert `workbench_layout` → 响应。

- 保存单飞串行 + 合并最新快照:请求在途时再变更,记最新快照,在途完成后再发最新;防止旧请求后到覆盖新状态。
- 成功清保存失败态;失败保留本地布局并置保存失败态,顶部提示可重试(重试发送当前本地列表)。

## 2. 模块分工

| 模块 | 职责与落点 |
| --- | --- |
| 端点词汇 `src/config/routes.ts` | 新增 `API_ROUTES.workbenchLayout` 与 `API_ROUTES.bankRecommended`(同步 `tests/unit/config/routes.test.ts`、`api-routes.test.ts`) |
| workbench 契约 `src/feature/workbench/validation.ts` | 卡片类型枚举、布局读/写 wire 契约(白名单枚举、有序去重校验) |
| workbench 表 `src/feature/workbench/infrastructure/db/workbench-schema.ts` | `workbench_layout`(账号唯一 + 有序卡片类型列表 + 更新时间);经 `src/db/schema.ts` barrel 导出 |
| workbench 用例 `application/usecases/queries.ts` / `service.ts` | 读:无记录派生默认列表;写:按账号 upsert 当前有序列表 |
| 端点 `src/app/api/workbench/layout/route.ts` | GET/PUT 经统一契约切面;PUT 入参 zod 白名单校验 |
| workbench 请求 `presentation/requests.ts` | `fetchWorkbenchLayout()`、`saveWorkbenchLayout(cards)`,响应复验 |
| workbench 状态 `presentation/store.ts` | 布局状态(loading/ready/error)、保存失败态、三卡数据切片与读取状态;`hydrateLayout/addCard/removeCard/moveCard/loadToday/loadRecentClassroom/loadRecommended/retrySave` |
| workbench 组合层 `presentation/components/` | 替换占位 `WorkbenchScreen`;新增模块根 hook `useWorkbenchScreen.ts`;`WorkbenchCard` 卡片壳(标题 + 上移/下移/移除 + 内容);`TodayScheduleCard`、`RecentClassroomCard`、`RecommendedPracticeCard` 纯展示件(含加载/空态/失败重试呈现);`AddCardDialog` 添加弹窗;整屏失败态与保存失败提示 |
| 题库域增量 | `bank/validation.ts` 推荐视图契约;`bank/application/usecases/queries.ts` `loadRecommendedPractice(userId)`;`bank/presentation/requests.ts` `fetchRecommendedPractice()`;`src/app/api/bank/recommended/route.ts`(GET);不改既有 `/api/bank/tree` 与写路径 |
| 复用 | 统一接口契约切面与会话;日历 `fetchCalendarEntries` 与 `selectTodaysSchedule`;课堂 `fetchClassroomCodes`;练习页 `subject/chapter` 入口;shadcn `Button`/`Dialog`/`Alert`;`@/util/date`;课堂语言显示映射;`zh-CN/workbench.json` 文案扩展 |
| 刻意不共用 | 不复用 calendar store 今日读域(其失败静默为空,与卡片独立失败态冲突),也不调用任何他域写动作;不复用带删除动作的 `TodayPanel`/`EntryRow` |

## 3. 调用链

- **前端读**:页面挂载 → `useWorkbenchScreen` → `store.hydrateLayout()` → 布局响应 → 逐卡 `loadToday/loadRecentClassroom/loadRecommended` → 各域请求 → 切片落态 → 组件重渲染。
- **前端写**:操作按钮 → `useWorkbenchScreen` 回调 → `store.addCard/removeCard/moveCard`(立即更新本地 layout)→ `saveWorkbenchLayout` → `PUT /api/workbench/layout` → 响应更新保存态。
- **后端主线**:`PUT /api/workbench/layout` → `withSessionApiContract`(会话 + zod)→ `saveWorkbenchLayout(userId, input)` → Drizzle upsert `workbench_layout` → `ApiResult`;`GET /api/workbench/layout` 同理读无则派生默认。
- **题库推荐**:`GET /api/bank/recommended` → `withSessionApiContract` → `loadRecommendedPractice(userId)` → 单条查询 → 视图或空。

## 4. 错误传播

| 失败类型 | 传播路径与终点 |
| --- | --- |
| 布局入参校验失败 | 服务端契约切面拒绝(INVALID_INPUT,HTTP 400)→ 客户端按保存失败提示;正常 UI 不生成非法列表 |
| 会话失效/越权 | 统一接口失败分支策略跳登录(沿用既有);读写均按会话 `userId` 隔离,跨账号不可见不可写 |
| 布局读取失败 | `store` 置整屏失败态 → 屏内失败文案 + 重试,不渲染卡片 |
| 单卡读取失败 | 仅该卡片切片置失败态 → 卡片内失败文案 + 重试,其他卡片不受影响;空数据走空态入口,不进错误态 |
| 布局保存失败 | 本地即时布局保留,置保存失败态 → 卡片区顶部提示 + 重试(重发当前本地布局);再成功自动消除提示 |

## 5. 关键裁决记录

- D-01(门一):卡片区单列纵向排布;标题行左「工作台」右「添加卡片」,添加入口常驻;移除不弹确认、可再加回。
- D-02(门一):今日安排卡片不直接复用 `TodayPanel`/`EntryRow`(内置删除写操作),改为只读行展示,复用日历请求函数与今日选择器;不共用 calendar store 今日读域以保留独立失败态。
- D-03(门二):布局保存整表覆盖 + 单飞串行合并最新快照;失败保留本地布局并提供重试。
- D-04(门二):题库推荐走新增只读端点 `GET /api/bank/recommended`,不修改既有 `/api/bank/tree` 契约。

## 6. 实现注意事项

- 新增 `workbench_layout` 表迁移由实现期经 drizzle-kit 生成并执行,本设计阶段只落 schema、不执行 SQL/迁移。
- 改 `src/config/routes.ts` 须同步端点/路由单测。
- 每次进入工作台重新读取布局与当前卡片数据,避免单例 store 残留旧「上次打开代码」。
- 所有他域数据只读,不触发任何他域写动作。