---
title: "设计决策记录: AXY-63 日程课表"
description: "新建日程弹窗新增「课表」分类，支持上传教务 PDF 课表或逐门手动输入，一次生成整学期重复课程日程"
sidebar_position: 3
version: 0.1
status: confirmed
based_on_proposal: 1.0
created: 2026-12-23
last_updated: 2026-12-23
owners:
  - 海渝
related:
  - ./story
  - ./proposal
  - ./proposal-appendix
  - ../../dev/adr/0006-drizzle-orm
  - ../../dev/adr/0010-i18n
  - ../../dev/adr/0017-playwright-e2e
  - ../../dev/adr/0033-store-centric-data-layer
  - ../../dev/adr/0035-pino-logging
  - ../../dev/adr/0046-word-text-extraction
normative_language: zh-CN
---

# 设计决策记录: AXY-63 日程课表

> 定位：代码即设计——契约、测试、骨架是设计本体。本文件只记「当初为什么这样设计」：当时的约束、考虑与否决过的备选、当时未考虑到的盲区、确认记录；不描述代码可读出的结构与规格，不复述 story / AC / proposal（引用编号与 D-xx）。回溯排查按 C-xx / D-xx / B-xx 取用。

## 1. 设计约束（设计当时）

| # | 约束 | 类别 | 来源 | 失效条件 |
| - | ---- | ---- | ---- | -------- |
| C-01 | 课表课程与课程日程只进入日历读域，不得进入计划收纳候选与 AI 对话日程工具 | 业务规则 | proposal D-06、BR-10 | 后续故事接入计划/AI 时另行设计 |
| C-02 | 普通日程的新建/编辑/删除、既有条目 wire 契约与展示行为不变 | 业务规则 / 存量兼容 | proposal AC-1、BR-09、1.4 | 长期 |
| C-03 | 重复课程整门生效：改删作用全部周次；编辑沿用现有字段（事项/具体内容/时间范围），不改周几/周次 | 业务规则 | proposal D-03、BR-03、1.2-5 | 长期（后续故事若放开单次例外再议） |
| C-04 | PDF 只面向指定学校版式；进程内文本提取 + 规则解析，不调用外部模型；原件不持久化、日志不记原文与个人信息 | 安全 / 业务规则 | proposal D-05、D-08、BR-06、BR-11 | 多校版式或模型方案另立故事 |
| C-05 | 样例 PDF 2 页、表头仅首页、部分单元格跨页、非嵌入中文字体映射（Adobe-GB1） | 环境 / 风险 | proposal 2.4、TR-01、TR-02 | 样例版本变化时重新核对 |
| C-06 | 新增 PDF 文本提取依赖须经 ADR 落盘，设计阶段不拍板库与版本 | 环境 / 风险 | proposal 5.1、TR-01；AGENTS 技术选型规则 | ADR 批准并完成最小验证后 |
| C-07 | 表结构变更经 Drizzle 1.0 RC 与 drizzle-kit 生成迁移；设计阶段不执行 SQL/迁移 | 环境 | ADR-0006；product_design 硬门禁 4 | 长期 |
| C-08 | 客户端读写经 store 居中 + 统一接口契约切面（JSON 入参、统一信封、字段级错误） | 环境 | ADR-0033；`src/app/api/contract.ts` | 长期 |
| C-09 | 既有计划收纳候选按 `planId IS NULL` 读 `calendar_entry`，AI 工具读写 `calendar_entry`；课表课程不得写入该表 | 业务规则 / 存量兼容 | proposal 2.1 行 10、BR-10；`queries.ts`、`agent-service/tool/server_calendar.py` | 后续故事改造条目模型时 |

## 2. 数据流向决策

| 决策 ID | 路径与处置（复用 / 小改 / 大改 / 新建） | 理由 | 依据约束 | 否决的备选与原因 | 落点 |
| ------- | ---------------------------------------- | ---- | -------- | ---------------- | ---- |
| D-01 | 课表课程持久化：新建独立业务表承载课程规则（事项、具体内容、上课日、起止时刻、起止周、单双周、第 1 周周一、归属账号）；**新建** | 整门改删单行天然一致；不写入 `calendar_entry`，计划候选与 AI 工具自动不受影响；存量数据零迁移 | C-01、C-03、C-09 | 把每次课展开写入 `calendar_entry`：整门改删需批量改；会进入计划候选与 AI 工具；周数×课程产生数百行冗余写入 | 新增 `src/feature/calendar/infrastructure/db/timetable-schema.ts`，经 `src/db/schema.ts` barrel 导出 |
| D-02 | 课程日程按查询区间由课程规则实时换算（BR-02），不物化存储每次课；**新建** | 课程规则单一真源；改时间/内容天然作用于全部周次；无写放大 | C-03、C-04 | 物化周次日程表并与规则双写：双真源漂移、改删需级联同步、与 D-01 否决同因 | 新增 `src/feature/calendar/domain/timetable.ts` 纯函数；`queries.ts` 读时展开 |
| D-03 | 日历读域：新增独立读端点 `GET /api/calendar/timetable-courses?week=` 返回该周课程日程视图（字段与既有条目视图同形并带课程归属标识）；store 在导航/今日两读域内与既有条目并行取数、合并为统一展示列表后交既有周视图/今日卡组件消费；**大改**（store 双读域合并与展示项类型扩展） | 不动既有 `/api/calendar/entries` 契约与计划/AI 消费方；周视图色块、今日安排组件可复用；读域失败重试沿用现有通道 | C-01、C-02、C-08 | 改造既有 entries 读端点返回混合条目：改既有 wire 契约、计划候选/AI 工具会读到课程泄漏（BR-10）、既有接口测试大范围返工；全部客户端换算：规则双端双真源 | 新增 `src/app/api/calendar/timetable-courses/route.ts`；改 `presentation/store.ts`、`requests.ts`、`validation.ts` 与展示组件类型 |
| D-04 | 课表写路径：新建课程端点族（手动创建 `POST /api/calendar/timetable-courses`、PDF 上传 `POST /api/calendar/timetable-courses/upload`、整门更新 `PUT /api/calendar/timetable-courses/{id}`、整门删除 `DELETE /api/calendar/timetable-courses/{id}`）；写后 store 复用既有写后失效（重取双读域）；**新建** | 课程实体与普通条目分离，整门语义清晰；校验/会话/错误统一走契约切面 | C-01、C-03、C-08 | 复用 `/api/calendar/entries` CRUD：参数与 id 语义混合、无法承载整门改删、泄漏进计划与 AI | `src/app/api/calendar/timetable-courses/`（route、upload、[id]）；`application/usecases/service.ts`；`config/routes.ts` |
| D-05 | PDF 上传链路：客户端读文件为 data URL 随 JSON 上传（沿用聊天附件传输模式）；服务端单次请求内完成校验 → 文本提取 → 规则解析 → 全部课程校验 → 单事务批量写入；任一环节失败整份不写入并返回字段级提示；**新建** | 复用统一契约切面、会话守卫与字段级错误；同步解析满足样例时延目标（≤3s）；整份原子性满足 BR-06 | C-04、C-08 | multipart FormData：契约切面以 JSON 解析为惯例，需另开解析与复验路径；异步任务队列：项目无排队设施且样例解析可同步完成 | `src/app/api/calendar/timetable-courses/upload/route.ts`；`application/usecases/service.ts`；`domain/timetable-pdf.ts` |
| D-06 | PDF 解析分层：文本提取（依赖库待 ADR，封装在单一函数边界）与规则解析（纯函数：提取后文本/版面 → 课程草稿）分离；**新建** | 提取库未获 ADR 前规则解析仍可落盘红靶与离线 fixture 测试；库可替换 | C-04、C-05、C-06 | 单体耦合提取库与规则解析：库选型阻塞设计与规则测试；测试依赖真实 PDF 库行为难稳定 | `src/feature/calendar/domain/timetable-pdf.ts`（提取边界 + 规则解析） |
| D-07 | 整门编辑/删除 UI 路径：周视图课程色块点击 → 共用弹窗进入课程编辑态（事项/具体内容/时间范围），保存调整门更新；删除确认文案提示删除全部周次并调整门删除；今日安排/未安排行内删除同样按课程整门删除；普通日程路径不变；**大改**（弹窗状态机、表单链与条目行扩展） | 满足 AC-5 与 D-03；普通日程入口与行为不变；删除确认不改既有普通条目文案 | C-02、C-03 | 为课表课程另开独立编辑页/管理页：超出 story 范围（proposal 1.2-4）；复用单条条目删除：无法整门删除 | `WeekEntryDialog.tsx`、`EntryForm.tsx`、`EntryRow.tsx`、`actions/forms.ts` |
| D-08 | 失败传播终点：入口校验失败 → 统一信封 `INVALID_INPUT` + 字段级 i18n key（表单就地提示）；PDF 无法识别 → 上传端点字段级错误（弹窗保持打开可重选）；未授权 → `UNAUTHORIZED`（既有失败分支跳登录）；未找到（课程不存在/非本人）→ `NOT_FOUND`；技术异常 → pino 留痕 + 读 `LOAD_FAILED` / 写 `SAVE_FAILED`（契约切面既有）；**复用** | 全部复用统一错误通道与 i18n 字段提示，不新增错误码族（识别失败用字段级错误承载） | C-08、C-04 | 新增独立错误码族：无消费差异，只增加状态映射面 | `src/app/api/contract.ts`、`src/config/error.ts`、`src/share/locales/zh-CN/calendar.json` |

失败传播终点：校验失败 → 字段级错误（`INVALID_INPUT`+`fieldErrors`，表单/弹窗就地提示）；业务冲突 → 无（本期无唯一冲突规则，重复创建按 BR-05 允许）；下游依赖异常 → PDF 提取/解析失败归字段级识别失败提示，不写库；权限拒绝 → 未登录 `UNAUTHORIZED`，非本人/不存在 `NOT_FOUND`；技术异常 → pino 留痕后读 `LOAD_FAILED` / 写 `SAVE_FAILED`。

## 3. 模块划分决策

### 3.1 盘点与处置

| 模块 / 落点 | 处置 | 职责边界与对接方式 | 理由 / 依据约束 | 否决的备选与原因 |
| ----------- | ---- | ------------------ | --------------- | ---------------- |
| 数据表 `infrastructure/db/timetable-schema.ts`（+ `src/db/schema.ts` barrel 导出） | **新建**（barrel 小改） | `timetable_course` 承载课程规则全部字段与归属账号；不触碰 `calendar_entry` | 单行整门一致、计划/AI 零泄漏（C-01、C-03、C-09）；D-01 | 复用 `calendar_entry`：整门改删批量、泄漏进计划/AI；已由 D-01 否决 |
| `validation.ts` | 小改 | 追加课程创建/更新/上传入参、周查询、课程日程视图契约与字段错误类型；既有条目 schema 与视图不动 | 域校验单一真源；既有契约零变更（C-02、C-08） | 新建独立 validation 文件：破坏域内单一真源惯例 |
| `domain/timetable.ts` | **新建** | 纯函数：周次对齐换算、单周课程日程展开、展示项合并排序（普通条目 + 课程日程）；无 React/DB | 读时派生的单一算法落点（D-02）；可离线单测 | 换算散在端点/客户端：双端双真源 |
| `domain/timetable-pdf.ts` | **新建** | 纯规则解析（提取文本/版面 → 课程草稿）与文本提取函数边界（库待 ADR，B-01） | D-06 分层；库未定也可先落解析红靶与 fixture | 提取与规则解析耦合：库选型阻塞规则测试（D-06 已否决） |
| `application/usecases/timetable-queries.ts` | **新建** | 读本人课程规则并展开指定周课程日程；既有 `queries.ts` 零改动 | 既有日历查询零回归（C-02）；`listUnplannedEntries` 不接触课程表（C-09） | 改 `queries.ts` 混入课程查询：既有读路径受影响面扩大 |
| `application/usecases/timetable-service.ts` | **新建** | 手动创建、整门更新、整门删除、PDF 上传导入（校验→提取→解析→全部校验→单事务批量写入）；既有 `service.ts` 零改动 | 整门语义与原子导入集中一处（BR-03、BR-06）；既有写路径零回归（C-02） | 追加进 `service.ts`：普通条目写路径同文件变更、职责混合 |
| `app/api/calendar/timetable-courses/route.ts` | **新建** | GET 周查询、POST 手动创建；薄壳走契约切面 | D-03、D-04 | 改造 `entries/route.ts`：既有 wire 契约破坏 |
| `app/api/calendar/timetable-courses/upload/route.ts` | **新建** | POST PDF 上传（JSON data URL）；薄壳走契约切面 | D-05 | 复用 `entries` POST：入参与语义混合 |
| `app/api/calendar/timetable-courses/[id]/route.ts` | **新建** | PUT 整门更新、DELETE 整门删除 | D-04、D-07 | 复用 `entries/[id]`：id 语义与整门语义混合 |
| `config/routes.ts` | 小改 | 追加 `API_ROUTES.timetableCourses` 与 `apiTimetableCourse(id)`；既有端点词汇不动 | 端点词汇唯一属主 | — |
| `presentation/requests.ts` | 小改 | 追加周读与课程建/传/改/删请求函数；既有条目请求不动 | 统一接口客户端请求层唯一入口 | — |
| `presentation/store.ts` | **大改** | 导航/今日两读域并行取普通条目与课程日程并合并展示项（新增展示项类型含 `courseId` 归属标识）；追加课程建/传/改/删写编排复用 `refreshAfterWrite`；竞态守卫沿用 | D-03 读域合并；普通日程读域行为不变（C-02） | 客户端各自取课程：读域不一致、失败态分散 |
| `domain/selectors.ts` / `domain/datetime.ts` | 小改 | 选择器与 `daySegments` 入参放宽到展示项（结构兼容），过滤规则不变 | 复用既有今日/未安排/分段派生 | 另写课程选择器：重复逻辑 |
| `presentation/components/WeekEntryDialog.tsx` | **大改** | 新建态顶部「普通日程 / 课表」分类栏（默认普通日程）；课表态挂载课表创建组合件；编辑态区分普通条目与课程日程并挂载课程编辑件；删除确认按类型传提示 | AC-1、AC-2、AC-5；D-07 | 为课表另开弹窗：非单弹窗分类切换（story 1.2-2） |
| `presentation/components/TimetableCreateForm.tsx` | **新建** | 课表创建组合层：「上传 PDF 课表 / 手动输入」方式切换 + 共用「第 1 周周一」字段 + 挂载方式表单 | AC-2；表单状态机（组合层） | 两种方式各开入口：不满足弹窗内切换表单 |
| `presentation/components/TimetableManualForm.tsx` | **新建** | 手动录入字段（课程名、具体内容/地点老师、周几、起止时间、起止周、单双周）与提交 | AC-3；组合层订阅写链 | 复用普通 EntryForm 扩展全部字段：普通表单状态机复杂化、回归风险 |
| `presentation/components/TimetablePdfUploadForm.tsx` | **新建** | PDF 文件选择、上传提交、识别失败就地提示与重选 | AC-4、AC-6；组合层订阅写链 | 独立上传页面：超出弹窗范围 |
| `presentation/components/TimetableCourseEditForm.tsx` | **新建** | 课程日程编辑字段（事项、具体内容、时间范围时刻）并提交整门更新 | AC-5、C-03；与普通 `EntryForm` 隔离避免回归 | 扩展 `EntryForm` 加课程分支：普通日程路径受影响（C-02） |
| `presentation/actions/timetable-forms.ts` | **新建** | 课表写流程链：手动创建、PDF 上传（读文件为 data URL）、课程编辑、课程删除确认；校验提交门复用同一 zod schema | 写链集中、错误分支复用 `useApiFailureHandler`；既有 `forms.ts` 零改动（C-02） | 追加进 `forms.ts`：普通表单链同文件变更、文件膨胀 |
| `presentation/components/EntryRow.tsx` | **大改** | 展示项类型放宽；课程日程行删除走课程删除链并传「删除全部周次」提示；普通条目路径不变 | AC-5；今日安排行内删除同按整门 | 课程行只读不删：不满足 AC-5 删除入口 |
| `presentation/components/EntryDeleteConfirm.tsx` | 小改 | 追加可选提示文案属性（课程删除提示全部周次）；缺省行为与文案不变 | AC-5；普通删除文案零变化（C-02） | 新写确认层：重复排版 |
| `TodayPanel.tsx` / `AgendaSideCard.tsx` / `UnscheduledPanel.tsx` | 小改 | 展示项类型放宽与透传；过滤规则沿既有选择器（课程恒带时间，不入未安排） | D-03、C-02 | — |
| `WeekView.tsx` / `WeekTimeGrid.tsx` / `WeekDayColumn.tsx` | 小改 | 展示项类型放宽；色块点击回调透传展示项（课程日程进课程编辑态） | AC-5；D-03 | — |
| `useCalendarPageClient.ts` / `CalendarPageClient.tsx` | 小改 | `openEdit` 承接展示项；弹窗开合与丢弃态按展示项类型切换 | D-07 | — |
| `src/share/locales/zh-CN/calendar.json` | 小改 | 追加分类/方式/课表字段/错误/整门删除提示文案 key；既有 key 不动 | i18n 单一真源（ADR-0010） | — |
| PDF 文本提取依赖 | 待 ADR（B-01） | 经 ADR 批准后在提取边界函数内接入；design 阶段只留函数边界与失败返回 | C-06 | 设计阶段拍板库：违反技术选型规则 |

### 3.2 调用链主线

- 读域（合并）：周视图/今日卡 ← store 双读域合并展示项 ← `fetchCalendarEntries` + `fetchTimetableOccurrences` ← `GET /api/calendar/entries?week=` + `GET /api/calendar/timetable-courses?week=` ← `listWeekEntries` + `listTimetableOccurrences`（`domain/timetable.ts` 展开）← `calendar_entry` / `timetable_course`。
- 写域（手动创建）：`TimetableManualForm` → `useTimetableForm` → `store.createTimetableCourse` → `requests.createTimetableCourse` → `POST /api/calendar/timetable-courses` → `timetable-service.createTimetableCourse` → 写 `timetable_course` → `refreshAfterWrite` 双读域重取。
- 写域（PDF 上传）：`TimetablePdfUploadForm` → `useTimetableUpload`（文件读为 data URL）→ `store.importTimetablePdf` → `requests.uploadTimetablePdf` → `POST /api/calendar/timetable-courses/upload` → `timetable-service.importTimetableCoursesFromPdf`（提取边界 → `parseTimetablePdf` 规则解析 → 全部校验 → 单事务批量写）→ `refreshAfterWrite`。
- 写域（整门改删）：周视图色块/今日行 → `WeekEntryDialog` 课程编辑态 → `TimetableCourseEditForm` / 课程删除确认链 → `store.updateTimetableCourse` / `deleteTimetableCourse` → `PUT/DELETE /api/calendar/timetable-courses/{id}` → `timetable-service` → `refreshAfterWrite`。

### 3.3 契约与数据模型变更摘要

- 数据模型：新增 `timetable_course` 表（字段清单见 D-01、B-02~B-04；约束：周次 1~30、`startWeek ≤ endWeek`、`endTime > startTime`、`weekday` 1~7、单双周三值）；`src/db/schema.ts` 追加导出；迁移生成/执行留待实现与开发者执行（C-07）。
- 契约清单（定义落 `validation.ts`）：课程创建入参、课程更新入参（事项/具体内容/起止时刻）、PDF 上传入参（第 1 周周一 + data URL，≤5MB）、周查询入参（周一锚点）、课程日程视图（条目视图同形 + `courseId`）与集合响应 schema；字段错误键扩展课程字段。
- 端点清单：`GET/POST /api/calendar/timetable-courses`、`POST /api/calendar/timetable-courses/upload`、`PUT/DELETE /api/calendar/timetable-courses/{id}`（`config/routes.ts` 登记）。
- 既有契约：`/api/calendar/entries` 读写、计划候选 `scope=unplanned`、AI 日历工具契约与 `calendar_entry` 表结构均不变。

### 3.4 步骤 3 直画清单与对接清单

- 直画（大改/新建 UI）：`WeekEntryDialog`（分类栏与课程编辑态）、`TimetableCreateForm`、`TimetableManualForm`、`TimetablePdfUploadForm`、`TimetableCourseEditForm`、`EntryRow`（课程删除与提示）。
- 对接（复用/小改 UI）：`EntryDeleteConfirm` 提示属性、`TodayPanel` / `AgendaSideCard` / `UnscheduledPanel` / `WeekView` / `WeekTimeGrid` / `WeekDayColumn` 展示项类型、`useCalendarPageClient` / `CalendarPageClient` 回调与弹窗态；基础控件复用既有 shadcn `tabs` / `dialog` / `input` / `textarea` / `button` / `alert-dialog`。

## 4. 当时未考虑到的与待确认项

| # | 类别 | 内容 | 当时原因 | 后续处置 |
| - | ---- | ---- | -------- | -------- |
| B-01 | 待确认 | PDF 文本提取库选型与版本（候选库字体兼容性） | 受 C-06 所限，待 ADR 最小离线验证 | 待定 |
| B-02 | 已确认 | PDF 单文件大小上限：5MB（前后端一致校验） | 技术默认值 | 开发者确认（2026-12-23） |
| B-03 | 已确认 | 课程周次上限：起始/结束周为 1~30 正整数，起始 ≤ 结束 | 技术默认值 | 开发者确认（2026-12-23） |
| B-04 | 已确认 | PDF 解析出的具体内容写入「场地 + 教师」 | 样例字段多，取写入具体内容的最小集 | 开发者确认（2026-12-23） |

## 5. 确认记录

| 步骤 | 确认项（大改 / 新建） | 确认人 | 日期 | 结论 | 备注 |
| ---- | --------------------- | ------ | ---- | ---- | ---- |
| 步骤 1 | D-01~D-08 | 海渝 | 2026-12-23 | 确认 | 确认 D-01~D-08；B-02 定 5MB、B-03 定 30 周、B-04 定场地+教师 |
| 步骤 2 | 3.1 大改/新建模块（数据表、domain、usecases、API、store、课表 UI 组件与写链） | 海渝 | 2026-12-23 | 确认 | 确认模块划分；澄清：普通日程与课程为两独立持久实体，课程日程为课程读时派生展示项，两者无外键父子关系 |

## 6. 后续修订

| 日期 | 修订内容 | 原因 | 关联 |
| ---- | -------- | ---- | ---- |
| 2026-12-23 | D-08 补正：统一契约 `ApiError` 增可选 `fieldErrors`，操作侧 `INVALID_INPUT` 可携带字段级错误（PDF 无法识别定位 `dataUrl`），不新增错误码 | 场景暴露签名缺口：契约切面原仅 schema 失败携带字段级错误，PDF 解析失败需字段级提示 | D-08、C-08 |
| 2026-12-23 | 模块落点细化：第 1 周周一字段由上传/手动两种方式表单各自承载（同一字段语义，切换方式不保留输入） | 骨架期避免跨表单错误传递复杂度，字段标签/校验同一 schema | 3.1、S-04 |
| 2026-12-23 | 步骤 3 落盘：schema + 契约 schema + 域/用例/端点空壳 + 前端骨架 + 红靶 7 文件 55 用例全红；既有受影响的 6 个日历单测文件 33 用例保持绿；迁移未执行 | 代码即设计交付 | 步骤 3 |