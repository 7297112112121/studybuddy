---
title: "实施计划与执行记录: AXY-63 日程课表"
description: "新建日程弹窗新增「课表」分类，支持上传教务 PDF 课表或逐门手动输入，一次生成整学期重复课程日程"
sidebar_position: 4
version: 1.0
status: done
based_on_proposal: 1.0
based_on_design: 0.1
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

# 实施计划与执行记录: AXY-63 日程课表

> 定位：记录任务池、波次编排依据与执行过程——为什么这样排、据什么判并行或串行、执行中偏离了什么及原因。任务、契约与测试定义不复制，指针指向 design.md D-xx 与代码路径。status：draft（实现计划初稿）→ approved（计划批准门通过）→ done（收束）。

## 1. 任务池（场景与契约 / 测试映射）

### 1.1 场景表（基本流 + 分支遍历）

| 场景 | 场景名称 | 流类型 | 分叉节点 | 前置条件 | 操作步骤 | 预期结果 | 对应测试 |
| ---- | -------- | ------ | -------- | -------- | -------- | -------- | -------- |
| S-01 | 手动录入课表整学期重复生成 | 基本流 | — | 已登录、无课程 | 打开新建弹窗→默认普通日程→切「课表」→「手动输入」→选第 1 周周一，填高等数学/周三/08:00–09:40/第 1–16 周/地点老师→保存 | 弹窗关闭；第 1–16 周每周三出现该课程日程，第 17 周不出现；事项=课程名、具体内容含地点老师 | 域 `timetable.test.ts`、查询 `timetable-queries.test.ts`、路由 `calendar-timetable-routes.test.ts`、UI `TimetableForms.test.tsx`、接口 `calendar-timetable.test.ts` |
| S-02 | 未登录访问课表端点 | 备选流 | 步骤 1 权限 | 无会话 | GET 周查询 / POST 手动 / POST 上传 / PUT / DELETE 各端点 | 均 401 `UNAUTHORIZED`，不读不写 | 路由 `calendar-timetable-routes.test.ts` |
| S-03 | 他人账号越权读改删 | 备选流 | 步骤 1 权限 | 账号 A 有课程、账号 B 登录 | B 查询 A 所在周；B 用 A 课程 id 调 PUT/DELETE | B 读到空列表；PUT/DELETE 404 `NOT_FOUND`；A 课程数据不变 | 接口 `calendar-timetable.test.ts` |
| S-04 | 手动入参不合法 | 备选流 | 步骤 1 参数校验 | 新建弹窗课表手动态 | 标题空/超长、周几越界、时间非法、结束≤开始、周次越界(31)、起止周颠倒、单双周非法、第 1 周周一非周一 | 400 `INVALID_INPUT` + 字段级错误 key；前端就地提示；不产生日程/不写库 | 路由 `calendar-timetable-routes.test.ts`、UI `TimetableForms.test.tsx` |
| S-05 | PDF 上传入参不合法 | 备选流 | 步骤 1 参数校验 | 新建弹窗课表上传态 | 未选文件、非 PDF data URL、伪造非 PDF 字节、超过 5MB、第 1 周周一非法 | 400 `INVALID_INPUT` + `fieldErrors.dataUrl`/`firstWeekMonday`；不写库 | 路由 `calendar-timetable-routes.test.ts` |
| S-06 | PDF 内任一课程字段不合法 | 备选流 | 步骤 1 业务状态/原子性 | 合法 PDF 版面但一门课程名超长 | 上传 PDF | 全部课程校验拦截，整份不写，`fieldErrors.dataUrl = calendar.error.pdfUnrecognized` | service `timetable-service.test.ts` |
| S-07 | 周次对齐/单双周/起止周过滤 | 备选流 | 步骤 2 业务状态 | 课程规则已建 | 查询第 2 周/第 3 周；早于第 1 周周一；单周/双周课程跨周查询 | 单周仅奇数周、双周仅偶数周；起止周含端点；区间外与早于第 1 周不产日程；跨年周次顺延 | 域 `timetable.test.ts`、接口 `calendar-timetable.test.ts` |
| S-08 | 整门更新（事项/具体内容/时间范围） | 备选流 | 步骤 3 业务状态 | 已有一门多周次课程 | 点击周视图课程色块→编辑事项/具体内容/起止时刻→保存；再查询其他周次 | 弹窗仅事项/具体内容/时间范围字段（无周几/周次）；保存后全部周次同步反映新值，周几/周次不变 | service `timetable-service.test.ts`、UI `TimetableForms.test.tsx`、接口 `calendar-timetable.test.ts` |
| S-09 | 整门删除（确认提示全部周次） | 备选流 | 步骤 3 业务状态 | 已有一门多周次课程 | 编辑态点删除→确认；或今日安排行内点删除→确认 | 确认层提示「该课程的全部周次日程都将被删除」；确认后整门删除，全部周次消失；取消不删 | UI `TimetableForms.test.tsx`、接口 `calendar-timetable.test.ts` |
| S-10 | PDF 上传直接生成与重复上传不去重 | 基本流/备选流 | 步骤 2 重复提交 | 合法 PDF、已选第 1 周周一 | 上传同一份 PDF 两次 | 首次成功即生成整学期课程日程并立即可查；第二次再生成一份同样日程（不去重） | service `timetable-service.test.ts`、接口 `calendar-timetable.test.ts`、UI `TimetableForms.test.tsx` |
| S-11 | 重复手动创建（无唯一冲突） | 备选流 | 步骤 1 唯一冲突 | 已有一门课程 | 再次提交相同课程 | 允许，产生两条独立课程记录（BR-05） | 接口 `calendar-timetable.test.ts` |
| S-12 | PDF 提取失败（损坏/库异常） | 异常流 | 步骤 2 下游依赖异常 | 上传损坏 PDF | 上传 | 400 `INVALID_INPUT` + `fieldErrors.dataUrl` 无法识别；整份不写；弹窗保持打开就地提示可重选 | service `timetable-service.test.ts`、路由 `calendar-timetable-routes.test.ts`、UI `TimetableForms.test.tsx`、接口 `calendar-timetable.test.ts` |
| S-13 | PDF 无法识别为课表版式 | 异常流 | 步骤 2 下游依赖异常 | 非课表 PDF 文本/空页/缺表头 | 上传 | 规则解析返回 ok:false → 同上字段级错误、不写库 | 域 `timetable-pdf.test.ts`、service `timetable-service.test.ts`、接口 `calendar-timetable.test.ts` |
| S-14 | 快速翻周并发读域竞态/读域失败 | 备选流 | 步骤 1 并发 | 已登录 | 连续发起两周 load，前序双读响应后到；课程日程读失败 | 过期响应整体丢弃不覆盖新读域；任一读域失败落 loadError 且不展示半份数据；今日读域同样合并课程日程 | store `store-timetable.test.ts` |
| S-15 | 提交中防重复提交 | 备选流 | 步骤 1 重复提交 | 手动表单合法 | 保存按钮连点两次 | 提交中禁用，请求只发一次 | UI `TimetableForms.test.tsx` |
| S-16 | 目标不存在/无课程 | 备选流 | 步骤 1/3 目标数据不存在 | 无课程或 id 不存在 | 查询周；PUT/DELETE 不存在 id | 查询返回空数组；PUT/DELETE 404 `NOT_FOUND` | 查询 `timetable-queries.test.ts`、路由 `calendar-timetable-routes.test.ts`、接口 `calendar-timetable.test.ts` |
| S-17 | 普通日程既有行为不变 | 回归 | 全流程 | 既有普通日程数据/操作 | 普通日程新建（默认分类）、编辑、删除与 AI 日程能力 | 表单字段、校验、展示、编辑、删除与改动前一致；既有单测/接口/E2E 保持绿 | 既有日历单测与接口测试、E2E 回归 |

8 项分支检查清单：权限=适用(S-02,S-03)；参数校验=适用(S-04,S-05,S-12)；业务状态约束=适用(S-06~S-09)；唯一冲突=不适用唯一约束但适用重复语义(S-11，BR-05 允许重复)；下游依赖异常=适用(S-12,S-13)；并发=适用(S-14)；重复提交=适用(S-10,S-15)；目标数据不存在=适用(S-16)。覆盖度复核：场景表每行均有测试落点，反查测试文件无孤儿用例。

### 1.2 任务池

| 任务 | 目标（让哪个测试靶由红变绿） | 场景 | 落点 | 测试靶 |
| ---- | ---------------------------- | ---- | ---- | ------ |
| T-01 | 实现周次对齐/单双周/周展开/展示合并纯函数 | S-01,S-07,S-14 | `src/feature/calendar/domain/timetable.ts` | `tests/unit/feature/calendar/domain/timetable.test.ts` |
| T-02 | 实现规则解析 `parseTimetablePdf`（表头列 x/节次时间/单元格课程/跨页/单双周/场地教师）；提取边界 `extractPdfPageTexts` 经 ADR 选库接入 | S-01,S-10,S-13 | `src/feature/calendar/domain/timetable-pdf.ts` | `tests/unit/feature/calendar/domain/timetable-pdf.test.ts` |
| T-03 | 实现 `listTimetableOccurrences` 读课程并展开指定周 | S-01,S-07,S-16 | `src/feature/calendar/application/usecases/timetable-queries.ts` | `tests/unit/feature/calendar/application/usecases/timetable-queries.test.ts` |
| T-04 | 实现 `create/update/delete/importTimetableCoursesFromPdf`（字段映射、NOT_FOUND、全部校验、单事务、字段级识别错误） | S-06,S-08,S-09,S-10,S-12 | `src/feature/calendar/application/usecases/timetable-service.ts` | `tests/unit/feature/calendar/application/usecases/timetable-service.test.ts` |
| T-05 | 端点族接线统一契约（会话守卫、入参复验、结果编码、动态段 id） | S-02,S-04,S-05,S-08,S-09,S-12,S-16 | `src/app/api/calendar/timetable-courses/{route,upload/route,[id]/route}.ts` | `tests/unit/app/api/calendar-timetable-routes.test.ts` |
| T-06 | 生成迁移并交开发者执行（AI 不执行 SQL/迁移） | 接口测试前置 | `src/db/migrations/`（`pnpm db:generate` 产出） | `tests/endpoint/calendar-timetable.test.ts` |
| T-07 | 实现 store 双读域并行合并+竞态守卫+课程写编排 | S-01,S-10,S-12,S-14 | `src/feature/calendar/presentation/store.ts` | `tests/unit/feature/calendar/presentation/store-timetable.test.ts` |
| T-08 | 实现课表写链 hooks（字段态、校验提交门、PDF 文件读 data URL ≤5MB、失败分支、提交防重、删除确认、整门更新） | S-01,S-04,S-08,S-09,S-10,S-12,S-15 | `src/feature/calendar/presentation/actions/timetable-forms.ts` | `src/feature/calendar/presentation/components/TimetableForms.test.tsx` |
| T-09 | 完善课表 UI 组件骨架（分类栏/方式切换/手动/上传/课程编辑/删除提示接线） | S-01,S-04,S-05,S-08,S-09,S-10,S-12,S-15 | `src/feature/calendar/presentation/components/{WeekEntryDialog,TimetableCreateForm,TimetableManualForm,TimetablePdfUploadForm,TimetableCourseEditForm,EntryRow,EntryDeleteConfirm}.tsx` | `tests/unit/feature/calendar/presentation/components/TimetableForms.test.tsx` |
| T-10 | 真实 PG 接口验证（跨账号隔离、整门改删、重复上传、原子失败） | S-01,S-03,S-07~S-11,S-13,S-16 | 端点族 + `timetable_course` 表（依赖 T-06 迁移） | `tests/endpoint/calendar-timetable.test.ts` |
| T-11 | PDF 提取库选型 ADR + 依赖接入 + 样例 PDF 最小离线验证（去敏，不入库个人信息） | S-01,S-10,S-12,S-13 | ADR 文档 + `extractPdfPageTexts` 适配 | 样例离线脚本（不入库）+ T-02 单测 |
| T-12 | E2E 与集成回归（AC-1~6 全流程、普通日程回归、AI 日程能力走查） | S-01,S-17 | `e2e/calendar-timetable.spec.ts` + 既有回归 | E2E + 既有单测/接口 |

契约与数据模型变更摘要：新增 `timetable_course` 表（`infrastructure/db/timetable-schema.ts`，barrel 导出）；`validation.ts` 追加课程创建/更新/上传/周查询/课程日程视图 schema 与字段错误类型；端点族见 `config/routes.ts`；`config/error.ts` `ApiError` 增可选字段级错误、`app/api/contract.ts` 透传（D-08 补正）；迁移 `20261223101653_timetable_course` 已应用。

## 2. 波次编排

| 波次 | 任务 | 目标 | 落点 | 测试靶 | 执行方式 |
| ---- | ---- | ---- | ---- | ------ | -------- |
| W1 | T-01 | 周次对齐/单双周/周展开/展示合并纯函数 | `src/feature/calendar/domain/timetable.ts` | `tests/unit/feature/calendar/domain/timetable.test.ts` | 主会话 |
| W1 | T-02 | PDF 规则解析（版面文本项 → 课程草稿/无法识别；提取边界暂留桩） | `src/feature/calendar/domain/timetable-pdf.ts` | `tests/unit/feature/calendar/domain/timetable-pdf.test.ts` | 主会话 |
| W2 | T-03 | 课表读查询：读本人课程并展开指定周 | `src/feature/calendar/application/usecases/timetable-queries.ts` | `tests/unit/feature/calendar/application/usecases/timetable-queries.test.ts` | 主会话 |
| W2 | T-04 | 课表写 service：建/整门改删/PDF 导入单事务与字段级错误 | `src/feature/calendar/application/usecases/timetable-service.ts` | `tests/unit/feature/calendar/application/usecases/timetable-service.test.ts` | 主会话 |
| W2 | T-05 | 课表端点族契约接线（会话/校验/错误编码/动态段） | `src/app/api/calendar/timetable-courses/{route,upload/route,[id]/route}.ts` | `tests/unit/app/api/calendar-timetable-routes.test.ts` | 主会话 |
| W2 | T-07 | store 双读域并行合并+竞态守卫+课程写编排 | `src/feature/calendar/presentation/store.ts` | `tests/unit/feature/calendar/presentation/store-timetable.test.ts` + 既有 store 单测（同步 URL 感知桩） | 主会话 |
| W2 | T-08 | 课表写链 hooks：字段态/校验/文件读 dataURL/失败分支/防重/删除确认 | `src/feature/calendar/presentation/actions/timetable-forms.ts` | `tests/unit/feature/calendar/presentation/components/TimetableForms.test.tsx` | 主会话 |
| W3 | T-09 | 课表 UI 组件接线完善（分类/方式/编辑/删除提示/状态完整性） | `src/feature/calendar/presentation/components/{WeekEntryDialog,TimetableCreateForm,TimetableManualForm,TimetablePdfUploadForm,TimetableCourseEditForm,EntryRow,EntryDeleteConfirm}.tsx` | `TimetableForms.test.tsx` + 既有日历组件单测 | 主会话 |
| W3 | T-06 | drizzle-kit 生成迁移文件（仅生成不执行，交开发者执行） | `src/db/migrations/` | 迁移产物 + 接口测试前置 | 主会话 |
| W3 | T-11 | PDF 提取库 ADR（开发者选型）+ 依赖接入 + 提取边界实现 + 样例离线验证 | ADR 文档 + `package.json` + `extractPdfPageTexts` | 样例离线验证（去敏不入库）+ T-02 单测 | 主会话（ADR 选型需开发者确认） |
| W4 | T-10 | 真实 PG 接口测试（迁移由开发者执行后运行） | 端点族 + `timetable_course` 表 | `tests/endpoint/calendar-timetable.test.ts` | 主会话 |
| W4 | T-12 | E2E 与集成回归（AC-1~6、普通日程与 AI 日程回归、收口自检包） | `e2e/calendar-timetable.spec.ts` + 收口验证 | E2E + 既有回归 + `scripts/pre-close-check.sh` | 主会话 |

波次图：`W1[T-01, T-02] → W2[T-03, T-04, T-05, T-07, T-08] → W3[T-09, T-06, T-11] → W4[T-10, T-12]`

编排依据：W1 两个域纯函数彼此无共享文件且被下游共同依赖，先行串行收绿；W2 五个任务落点文件互不相交（用例两个独立文件、三个端点壳、store、actions），测试桩边界各自独立，无接口运行时依赖，可并行；T-06 迁移生成与 T-11 提取库选型放在 W3（T-11 需先经 ADR 开发者选型，T-06 生成后交开发者执行迁移，T-10 真实 PG 接口测试依赖迁移执行后才可运行）；T-09 组件对接在 hooks 就绪后收尾；T-12 收口回归全特性最后执行。共享文件判定：T-02 与 T-11 同触 `timetable-pdf.ts`，分属 W1/W3 串行；T-07 与既有 store 测试桩同波内由同一会话处理避免冲突。

### 2.1 计划批准记录

| 版本 | 批准人 | 日期 | 结论 | 修订说明 |
| ---- | ------ | ---- | ---- | -------- |
| 1.0 | 海渝 | 2026-12-23 | 批准 | W1→W2→W3→W4 按序执行；T-11 提取库选型另经 ADR 提请确认 |

## 3. 执行记录

| 日期 | 波次 / 任务 | 事件 | 内容与原因 | 关联 |
| ---- | ----------- | ---- | ---------- | ---- |
| 2026-12-23 | 设计 / 步骤 3 | 设计修正 | D-08 补正：`ApiError` 增可选 `fieldErrors`，操作侧 `INVALID_INPUT` 可携带字段级错误（PDF 无法识别定位 `dataUrl`），不新增错误码；第 1 周周一字段由两种方式表单各自承载（同字段语义） | D-08、3.1 |
| 2026-12-23 | W1 T-01/T-02 | 完成 | 实现周次对齐/单双周/周展开/展示合并与规则解析；`timetable.test.ts`、`timetable-pdf.test.ts` 全绿 | T-01、T-02 |
| 2026-12-23 | W2 T-03/T-04/T-05/T-07/T-08 | 完成 | 实现课表查询、写 service、端点族、store 双读合并与写链 hooks；课表单测与既有 store 单测（URL 感知桩）全绿；同步 `tests/unit/config/api-routes.test.ts` 端点锁定 | T-03~T-05、T-07、T-08、L-04 |
| 2026-12-23 | W3 T-09 | 完成 | 课表 UI 组件分类栏/方式切换/编辑/删除提示接线核对，日历域 30 个单测文件 240 例全绿 | T-09 |
| 2026-12-23 | W3 T-06 | 完成 | `pnpm exec drizzle-kit generate --name timetable_course` 生成 `src/db/migrations/20261223101653_timetable_course/`；开发者授权后 `pnpm db:migrate` 应用成功 | T-06、L-03 |
| 2026-12-23 | W3 T-11 | 完成 | ADR-0053 选型 pdfjs-dist@6.5.438（开发者确认）；实现 `extractPdfPageTexts`（legacy Node、cMaps/标准字体本地路径、viewport 坐标归一）；本地样例离线验证去敏通过（2 页 20 门课程，畸形字节干净抛错，样例不入库）；按真实版式增强解析器跨页/多行元信息/左列时间配对，契约与既有断言未改 | T-11、ADR-0053、L-01、L-02 |
| 2026-12-23 | W4 T-10 | 完成 | `pnpm test:endpoint tests/endpoint/calendar-timetable.test.ts` 7 例通过（跨账号隔离、整门改删、重复上传、原子失败）；既有日历接口回归 36 例通过 | T-10、L-03、L-05 |
| 2026-12-23 | W4 T-12 | 完成 | 新增 `e2e/calendar-timetable.spec.ts`（手动创建整学期重复/编辑整门/删除提示/PDF 失败就地提示）4 例通过，既有日历 E2E 回归 21 例通过；dev 全栈冒烟通过（零 console error、零 HTTP≥400）；因本机浏览器版本缺失使用系统 Chrome 临时配置运行，临时文件已删除 | T-12 |
| 2026-12-23 | W4 T-12 / 收口自检 | 裁定 | `pre-close-check.sh` 中 format:check、lint、type-check 通过；开发者指示跳过 Stryker 与 mutation 审计并直接合并，故未产出 Stryker 分数与测试经济证书，不声明 pre-close 全绿 | 开发者裁定、T-12 |
| 2026-12-23 | 收束 / CI 修复 | 完成 | rebase origin/master 解决 `requests.ts` 冲突（移除 AXY-67 已删除的 `confirmCalendarDelete`）；同步 `tests/unit/share/locales/messages.test.ts` calendar.error 十八键锁定（新增课表错误键）；目标单测 268 + 文案 11 通过 | AXY-63、CI-10、AXY-67 |

## 4. 遗留项

| # | 遗留项 | 类别 | 原因 | 去向 |
| - | ------ | ---- | ---- | ---- |
| L-01 | PDF 文本提取库选型与版本（B-01） | 已关闭 | 已由 ADR-0053 选型 pdfjs-dist@6.5.438 并接入 | ADR-0053 |
| L-02 | 真实样例 PDF 含个人信息不入库；解析验证使用本地样例 + 合成 fixture | 已关闭 | T-11 本地离线验证完成，样例未入库，报告仅去敏汇总 | ADR-0053 |
| L-03 | 数据库迁移生成/执行 | 已关闭 | 迁移已生成并经开发者授权执行 `pnpm db:migrate` 成功 | T-06、T-10 |
| L-04 | 既有 store 单测 fetch 桩需在 T-07 改为 URL 感知（双读域新增第二请求） | 已关闭 | T-07 已改为 URL 感知 fetch 桩并全绿 | T-07 |
| L-05 | 既有 store 读域实现的 URL 感知 mock、端点接口测试真实运行 | 已关闭 | URL 感知 mock 与真实 PG 接口测试均已完成 | T-07、T-10 |
| L-06 | 后续故事：单次调课/停课例外、多校版式、课程接入计划与 AI 日程工具 | 待后续故事 | 本故事范围外（proposal 1.2-3/1.2-5） | 后续 product_story |

## 5. 收束记录

| 项目 | 结论 |
| ---- | ---- |
| 计划完成度 | W1~W4 全部任务完成（T-01~T-12）；T-12 的 Stryker 与 mutation 审计项经开发者裁定跳过 |
| 收口验证 | format:check / lint / type-check PASS；单测 240、接口 7+36、E2E 4+21、dev 冒烟通过；Stryker 与 mutation 审计按开发者指示跳过（2026-12-23），未声明 pre-close 全绿 |
| 设计回流 / 遗留 | 无设计回流；L-01~L-05 已关闭，L-06 留后续故事 |
| 收束日期 | 2026-12-23 |