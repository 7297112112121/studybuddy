# 实施计划 —— AXY-38 课堂代码运行

## 1. 头部信息

| 项目 | 内容 |
| ---- | ---- |
| 关联 Proposal | `docs/product/AXY-38-classroom-code-run/proposal.md`(version 1.0,status approved) |
| 设计执行人 | 海渝(Claude 协同,product_design 技能) |
| 创建时间 | 2026-12-13 |
| 状态 | 待开发 |

> **生命周期提示**:本文件仅用于编码阶段追踪;编码收束(plan_and_implement 收尾)经开发者确认成果后**删除本文件**,不入提交。

## 2. 复用与新建盘点

### 后端

| 模块 / 数据表 / Service / API | 处置 | 落点路径 | 理由 |
| ----------------------------- | ---- | -------- | ---- |
| 端点壳模式(契约切面) | 复用 | `src/app/api/contract.ts` | 会话守卫/复验/错误归一切面既有 |
| 作用域查询模式 | 复用模式+新建文件 | `src/feature/classroom/application/usecases/run.ts` | 运行用例新建,沿用归属校验模式 |
| classroom_code/classroom_state/classroom_draft 三表 | 复用不动 | `src/feature/classroom/infrastructure/db/classroom-schema.ts` | 运行记录无既有载体 |
| classroom_run_record 表 | 新建 | 同上 | 运行记录终态追加型,code_id+createdAt 索引支撑淘汰 |
| 运行 wire 契约与可运行判定 | 新建条目 | `src/feature/classroom/validation.ts` | 契约单一真源扩展 |
| Piston 适配器 | 新建 | `src/feature/classroom/infrastructure/piston-client.ts` | 外部执行引擎 HTTP 封装与响应映射 |
| 运行端点壳 | 新建 | `src/app/api/classroom/run/route.ts` | 沿用壳纪律 |
| API_ROUTES 条目 | 复用+新增 | `src/config/routes.ts` | 本树属主窗口(已核实 AXY-40 未持有) |
| 域错误码 | 复用不动 | `src/feature/classroom/error.ts` | 越权/不存在走 NOT_FOUND,入参走 INVALID_INPUT,无新域码 |

### 前端

| 组件 / 布局 / 页面 | 处置 | 草稿条目 | 落点路径 | 理由 |
| ------------------ | ---- | -------- | -------- | ---- |
| 页面 `(app)/classroom/page.tsx` | 复用不动 | 无 | `src/app/(app)/classroom/page.tsx` | 薄壳+客户端组合层形态已合规 |
| classroom-page-client | 小改 | 无 | `src/feature/classroom/presentation/components/classroom-page-client.tsx` | 装配运行入口与输出面板 |
| DraftToolbar | 小改 | 无 | `.../components/draft-toolbar.tsx` | 加运行按钮+运行中禁用态 |
| RunOutputPanel | 新建 | 无(开发者裁定直接落骨架) | `.../components/run-output-panel.tsx` | 输出/报错分离呈现+全状态陈列 |
| store 运行编排 | 复用+扩展 | 无 | `src/feature/classroom/presentation/store.ts` | runStatus/runResult/runError/runNotice 状态与 runCode 编排 |
| requests 运行函数 | 复用+新增 | 无 | `src/feature/classroom/requests.ts` | 端点词汇与响应复验承接 |
| i18n 词汇 | 小改 | 无 | `src/share/locales/zh-CN/classroom.json` | toolbar.run/running 与 runPanel.* 文案组 |

## 3. 场景与契约映射表

| 场景编号 | 场景描述 | 后端签名 / 路径 | 前端组件 / 函数路径 | 对应测试用例路径 |
| -------- | -------- | ---------------- | -------------------- | ---------------- |
| S-01 | 基本流:一键运行成功(快照执行,输出呈现) | `runClassroomCode` @ `usecases/run.ts`;`POST /api/classroom/run` | `runCode` @ `store.ts`;`RunOutputPanel` | `tests/endpoint/classroom-run.test.ts`(成功/未保存载荷)+ `tests/unit/.../store.test.ts` 运行编排 |
| S-02 | 备选流:程序报错退出(RE/SG)归完成,报错走 stderr | `executeOnPiston` 映射 @ `piston-client.ts` | `RunOutputPanel` stderr 区 | `tests/unit/.../piston-client.test.ts` RE/SG 臂 + `run-output-panel.test.tsx` 报错区 |
| S-03 | 备选流:超时(TO)归已超时 | `executeOnPiston` TO 臂;`run_timeout=10000` 同源 | `RunOutputPanel` 超时提示 | `piston-client.test.ts` 编译/运行 TO 臂 + `classroom-run.test.ts` 超时臂 + `run-output-panel.test.tsx` 超时 |
| S-04 | 备选流:运行中重复发起拦截(同份单飞) | 不适用(入口态拦截) | `runCode` in-flight 拦截;`DraftToolbar` running 禁用 | `store.test.ts` 同份单飞 + `toolbar.test.tsx` 运行中禁用 |
| S-05 | 备选流:语言不支持(防御分支,四档全支持下不可达) | 不适用(端点 zod 枚举兜底) | `runCode` 可运行判定置 `runNotice` | `store.test.ts` 语言不支持 + `run-output-panel.test.tsx` 说明提示 |
| S-06 | 备选流:代码不存在/非本人(NOT_FOUND) | `runClassroomCode` 归属校验 | 不适用(错误码经判别联合) | `classroom-run.test.ts` 跨用户臂 |
| S-07 | 备选流:入参校验失败(INVALID_INPUT) | 端点壳 schema 复验 | 不适用 | `classroom-run.test.ts` 超限臂 + `validation.test.ts` 运行入参契约 |
| S-08 | 备选流:未登录(UNAUTHORIZED) | 端点壳会话守卫 | 不适用 | `classroom-run.test.ts` 未登录臂 |
| S-09 | 备选流:输出超长截断+标注(OL/EL 与服务端兜底) | `runClassroomCode` 截断至 `CLASSROOM_RUN_OUTPUT_MAX` | `RunOutputPanel` 截断标注 | `run.test.ts` 截断例 + `run-output-panel.test.tsx` 截断 |
| S-10 | 异常流:Piston 不可达/内部错误归已失败(失败原因呈现) | `executeOnPiston` XX/网络臂(`PISTON_SERVICE_UNAVAILABLE`) | `runCode` 业务失败臂写回;`RunOutputPanel` 失败原因 | `piston-client.test.ts` XX/HTTP/网络臂 + `store.test.ts` 业务失败臂 + `run-output-panel.test.tsx` 失败 |
| S-11 | 异常流:落库失败原样上抛(纪律口径,经切面归一技术失败,结果不呈现) | `runClassroomCode` 不捕获不转译 | `runCode` 兜底码轻标记 `runError` | `run.test.ts` 落库失败例 + `store.test.ts` 技术失败例 + `run-output-panel.test.tsx` 轻标记 |

> 场景表逐行对应,反查无孤儿场景、无孤儿测试。

## 4. 接口契约与数据模型变更

| 契约 / 模型文件路径 | 变更类型 | 变更摘要 | 迁移状态 |
| -------------------- | -------- | -------- | -------- |
| `src/feature/classroom/infrastructure/db/classroom-schema.ts` | 修改 | 新增 `classroom_run_record` 表(code_id 外键/language/status 终态枚举/stdout/stderr/duration_ms/created_at,code_id+created_at 索引)与 `classroom_run_status` 枚举 | 未执行(由开发者执行 db:generate/db:migrate,SQL 入库评审) |
| `src/feature/classroom/validation.ts` | 修改 | 运行入参/结果视图 schema、`CLASSROOM_RUN_TIMEOUT_MS=10000`、`CLASSROOM_RUN_OUTPUT_MAX=65536`(建议值,已随签名确认)、`CLASSROOM_RUN_KEEP_COUNT=10`、`RUNNABLE_LANGUAGES` 与 `isRunnableLanguage` | 不适用 |
| `src/config/routes.ts` | 修改 | `API_ROUTES.classroomRun` 条目 | 不适用 |
| `src/feature/classroom/requests.ts` | 修改 | `runClassroomCode` 请求函数 | 不适用 |
| `src/share/locales/zh-CN/classroom.json` | 修改 | toolbar.run/running 与 runPanel.* 文案组 | 不适用 |
| `compose.dev.yaml` / `compose.yaml` | 待修改(实施期) | 新增 piston 服务(镜像钉 tag、privileged、仅内网、无宿主端口)+ `PISTON_URL` 环境变量注入 | 不适用 |

> 校验规则中的业务语义项已经开发者确认;`RUN_OUTPUT_MAX=64KB` 与 `run_memory_limit=256MB` 为技术默认值,已随签名清单确认;`PISTON_RUN_MEMORY_LIMIT` 实施期落适配器。

## 5. TDD 脚手架状态确认(Checklist)

- [x] 测试用例已全部落盘且运行呈全红(单元轨 23 红+接口轨 4 红,失败原因均为实现缺失,无编译错误型红残留;validation 运行契约为锁定用例随第 4 步绿)
- [x] 编译 / 类型检查通过(骨架自洽,仅环境型 LayoutProps/setup 既有项)
- [x] 业务逻辑为空:方法壳占位抛错,无越权实现
- [x] 前端项目可编译渲染(类型检查通过,页面装配完成)
- [x] 前后端契约一致(请求层 `runClassroomCode` 与端点壳同源 schema)
- [x] 覆盖度经开发者确认(日期:2026-12-13,【测试与全红确认】门通过)

## 6. 开发任务拆解(Checklist)

### 后端(补全逻辑,让测试全绿)

- [ ] 补全 `executeOnPiston`(PISTON_URL 读取、请求组装含 run_timeout/内存限额/主文件名映射、响应三臂映射),使 `tests/unit/feature/classroom/infrastructure/piston-client.test.ts` 由红变绿
- [ ] 补全 `runClassroomCode`(归属校验、执行发起、输出截断、终态写入、滚动淘汰、落库失败原样上抛),使 `tests/unit/feature/classroom/application/usecases/run.test.ts` 与 `tests/endpoint/classroom-run.test.ts` 由红变绿
- [ ] 开发者执行 `npm run db:generate` + `npm run db:migrate`(迁移 SQL 入库评审,禁手改)

### 前端(完善细节,对接契约)

- [ ] 补全 store `runCode` 编排(可运行判定→快照固化→发起→终态写回→轻标记/说明提示),使 `tests/unit/feature/classroom/presentation/store.test.ts` 运行编排便例由红变绿
- [ ] 部署编排:compose.dev.yaml/compose.yaml 增 piston 服务与 PISTON_URL 注入(验证:容器 up 后 `GET /api/v2/runtimes` 可达且含四档运行时)

### e2e(收口期)

- [ ] 新增运行关键旅程 e2e(运行→输出/报错/超时呈现,ARIA 锚断言,执行臂经桩或真实 Piston 按环境门控)

## 7. 开发者确认记录

| 轮次 | 日期 | 确认人 | 结论(确认 / 驳回 + 原因) |
| ---- | ---- | ------ | --------------------------- |
| 1 | 2026-12-13 | 海渝 | 待确认 |
