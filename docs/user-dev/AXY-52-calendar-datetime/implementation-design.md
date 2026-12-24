# 核心实现设计方案: AXY-52 日程起止时间扩充到年月日

> 来源: `docs/product/AXY-52-calendar-datetime/proposal.md`(v1.0 approved)与附录;本方案经门二确认后落盘,随第 8 步设计产出提交。

## 1. 数据流向

### 1.1 写路径(页面表单)

`EntryForm`(起止 `datetime-local` 输入) → `useEntryForm.handleSubmit`(必填预检 → 同一 `calendarEntryInputSchema.safeParse`) → `useCalendarStore.createEntry/updateEntry` → `requests.ts`(POST/PUT JSON:`date/title/content/startTime/endTime`) → `/api/calendar/entries` 契约切面(`withSessionApiContract` zod 复验) → `application/usecases/service.ts` `createEntry/updateEntry` → Drizzle `calendar_entry`。

- wire 起止值统一为本地日期时间 `YYYY-MM-DDTHH:MM`(与 `datetime-local` 同形,分钟粒度);`start/end` 双 null 或双非 null(开关态编码);结束严格晚于开始按固定宽度字符串比较成立。
- 带时间条目:所属日期 `date` 归一为开始日期(`startTime` 日期部分);无时间条目按提交 `date` 写入。
- 读回条目视图时,DB `timestamp` 字符串转回 `YYYY-MM-DDTHH:MM`。
- 写成功后 `refreshAfterWrite` 并行重取导航读域与今日读域。

### 1.2 读路径(周视图 / 今日卡 / 未安排卡)

`CalendarPageClient` 按 URL 周锚 → `store.load/loadToday` → `GET /api/calendar/entries?week=` → `queries.listWeekEntries/listMonthEntries` → 区间重叠查询:

- 无时间条目:`entry_date` 落在查询日期闭区间内;
- 带时间条目:`start_time < 区间结束次日 00:00:00` 且 `end_time > 区间开始 00:00:00`;
- 存量「仅开始」条目(`end_time` 为 null):按 `start_time` 落在区间内判定(保持既有 30 分钟短色块展示)。

查询结果映射为完整日期时间并按既有排序口径排序(所属日期升序,同日无时间在前,带时间按开始时间升序)→ 响应经 `calendarEntryViewsSchema` 复验 → `store.entries/todayEntries` → `WeekView` 按覆盖日期切分 → `WeekTimeGrid`/`WeekDayColumn` 每日列渲染当天段;`CalendarPageClient` 经 `selectors` 派生今日安排卡(当天被覆盖且带时间条目)与未安排卡(无时间条目);`AgendaSideCard` 复用两面板。

覆盖日期按半开区间 `[开始, 结束)` 派生:结束时刻恰为某日 00:00 时该日不计入;当天段从覆盖日 00:00 到次日 00:00 裁切,整日覆盖文案为「全天」。

### 1.3 计划域读写路径

- 读:`PlanView` → `GET /api/plans/{id}/entries` → `plan/application/usecases/service.ts` 读取条目视图 → `domain/linear.ts` 排序(带时间按开始日期时间升序)与计划区间派生(终点取带时间条目结束日期,无结束取所属日期)→ `PlanEntryCard`/`CollectEntryModal` 展示跨日信息。
- 写:`plan_create_entry`(计划内新建日程)→ 统一接口 `POST /api/calendar/entries`(携 `planId`)→ 同一日程契约与服务。

### 1.4 AI 写路径

对话 → `agent-service/tool/server_calendar.py`(`calendar_create`/`calendar_update`)或 `tool/server_plan.py`(`plan_create_entry`)→ `adapters` 经统一接口 POST/PUT → 同一 Next 契约与服务 → 工具成功回执 entryId 并写 metadata `calendar_changed`/`plan_changed` → 事件桥发布会话事件 → 同屏日历/计划 store `invalidateAll()` 整域重取;失败不发事件、不落库。

## 2. 模块分工

| 模块 | 职责与落点 |
| --- | --- |
| 契约单一真源 `src/feature/calendar/validation.ts` | 新增完整本地日期时间格式判定与 wire 收口成员(格式判定、日期/时刻拆取、DB timestamp 字符串互转);写/读契约起止升级为完整日期时间;保留开关态编码与结束>开始 refinement;校验文案键沿用既有 `calendar.error.*` |
| 域纯函数 `src/feature/calendar/domain/datetime.ts`(新增) | 覆盖日期切分 `daySegments(entry)`、当天段文案 `daySegmentLabel(entry, date)`(整日「全天」)、日期时间算术复用 `@/util/date` |
| 域纯函数 `grid.ts` / `selectors.ts` | 按当天段布局色块(重叠并列均分);`selectTodaysSchedule` 改为当天被覆盖且带时间条目;`selectWeekUnscheduled` 不变 |
| 读用例 `application/usecases/queries.ts` | 周/月区间重叠查询(Drizzle `or`/`and`/`lt`/`gt` 组合);DB timestamp → wire 日期时间映射;排序保持 `compareEntries` 口径 |
| 写用例 `application/usecases/service.ts` | 写路径 wire → DB timestamp 映射;带时间条目 `entryDate` 归一为开始日期;读回视图格式化;删除/归属逻辑不变 |
| 数据表 `infrastructure/db/calendar-schema.ts` | `startTime`/`endTime` 由 `time` 改为 `timestamp({ mode: "string", precision: 0 })`(无时区本地墙钟);`entryDate`、`planId`、`orderValue` 与索引保留;迁移不执行 |
| 表单链 `EntryForm.tsx`、`actions/forms.ts`、`WeekEntryDialog.tsx`、`CalendarPageClient.tsx` | 起止控件改为 `datetime-local`(复用 `Input`);`useEntryForm` 起止态承载完整日期时间;槽位预填由「槽所在日 + 槽起止」拼接;编辑预填原值;标题新建预填空 |
| 周视图 `WeekView.tsx`、`WeekTimeGrid.tsx`、`WeekDayColumn.tsx` | 以覆盖日期当天段为渲染单元;任一天段点击打开同一原条目编辑弹窗;色块 `data-testid` 补日期避免跨日同条目多列重复 |
| 侧栏 `TodayPanel.tsx`、`EntryRow.tsx` | 今日卡条目展示当天段文案;未安排卡与无时间条目复用不改 |
| 计划域 `plan/domain/linear.ts`、`plan/service.ts`、`PlanEntryCard.tsx`、`CollectEntryModal.tsx` | 跨日排序、计划区间派生与展示;`plan/validation.ts` 复用更新后的 `calendarEntryViewSchema` |
| `agent-service/tool/server_calendar.py`、`tool/server_plan.py` | 工具入参文档与口径升级为完整日期时间(参数名不变);`adapters/*`、`registry.py`、事件桥复用不改 |
| i18n `src/share/locales/zh-CN/calendar.json` | 校验文案沿用既有键(`invalidTime`/`endTimeAfterStart`/`startTimeRequired`/`endTimeRequired`);当天段展示如需新键在此登记 |

## 3. 调用链

- **页面新建**:点空槽/标题按钮 → `CalendarPageClient.openCreate/openCreateTitle`(槽位拼接 `date` + 槽起止为完整日期时间)→ `WeekEntryDialog` → `EntryForm` → `useEntryForm.handleSubmit`(必填预检 → schema 校验 → payload)→ `store.createEntry` → `requests.createCalendarEntry` → `POST /api/calendar/entries` → `withSessionApiContract` → `service.createEntry` → Drizzle INSERT → 返回条目视图 → `refreshAfterWrite` → 重渲染。
- **页面编辑**:点色块任一天段/未安排卡点行 → `WeekEntryDialog` edit 模式预填原起止 → 同保存链 → `PUT /api/calendar/entries/[id]` → `service.updateEntry`。
- **AI 写**:对话 → python 工具 → `adapters` HTTP → 同一 API → `service` → 回执 entryId → metadata 事件 → `CalendarEventBridgeMiddleware`/`PlanEventBridgeMiddleware` → Next `chat-stream` → 对应 store `invalidateAll()`。
- **计划读**:`PlanView` → 计划读接口 → `listPlanEntries` → `sortPlanEntries`/`derivePlanRange` → 卡片展示。

## 4. 错误传播

| 失败类型 | 传播路径与终点 |
| --- | --- |
| 客户端校验失败 | 提交门与 `calendarEntryInputSchema.safeParse` → `toFieldErrors` → 字段下方提示(`startTimeRequired`/`endTimeRequired`/`endTimeAfterStart`/`invalidTime` 等),不发请求 |
| 服务端入参校验失败 | `withSessionApiContract` → 统一信封 `{ok:false,error:INVALID_INPUT,fieldErrors}` → `handleApiFailure` `onInvalidInput` 回填字段错误 |
| 会话失效/越权 | 契约切面 401 → 统一失败分支跳登录;越权/不存在按 NOT_FOUND 归一,页面 `onNotFound` 静默重同步 |
| 保存失败/读失败 | `onFailure` → `formError` 呈现「保存失败,请重试」;读失败 `loadError` → 周视图/未安排卡失败态 + 重试 |
| AI 工具失败 | 参数非法 `ValueError` 或接口错误 `InternalApiError` → 工具返回 ERROR 文本回执,不落库、不发变更事件;页面数据不变 |
| 存量兼容 | 存量「仅开始」条目读视图 `endTime` 允许 null,按既有 30 分钟短色块渲染;写路径仍按 BR-01 拦截单端值 |

## 5. 关键裁决记录

- D-01(门二):契约字段与数据库列保持 `startTime`/`endTime` 命名,wire 值升级为 `YYYY-MM-DDTHH:MM`;DB 列 `time` → `timestamp(0)` 无时区,保留 `entry_date` 与既有索引;迁移 SQL 以 `USING entry_date + start_time`(及 `end_time`)回填存量单日行。
- D-02(门一):起止控件采用 `datetime-local` 单控件(起止各一,复用 `Input`,分钟粒度)。
- D-03(门一):跨日条目周视图色块与今日安排卡显示当天段文案,整日覆盖显示「全天」;编辑弹窗仍显示完整起止。

## 6. 实现注意事项

- 迁移由开发者在实现期经 drizzle-kit 生成并执行;类型变更产生 `SET DATA TYPE timestamp(0)` 时须在 `USING` 子句补 `entry_date + start_time` / `entry_date + end_time` 转换并覆盖存量迁移测试(本设计阶段不执行 SQL/迁移)。
- 存量「仅开始」条目(`startTime` 非空、`endTime` 为 null)保持可读可渲染,写入路径不再产生。
- 色块 testid 承载日期(`week-block-${entryId}-${date}`)以区分跨日条目多列渲染;E2E 前缀定位 `[data-testid^="week-block-"]` 仍成立。
- 触碰 `src/config/routes.ts` 时须同步 `tests/unit/config/api-routes.test.ts`(本设计不改路由表)。
- 迁移属主窗口:`src/db/migrations/` 任一时刻仅一个工作树修改;实现前复核其他活跃树工作区 clean。
- 质量基线:分支覆盖率 ≥60(CI 增量分母)、变异杀死率 ≥70;禁跑全量测试,禁未批准真实模型 API。