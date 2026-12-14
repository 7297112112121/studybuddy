# 实施计划 —— AXY-42 交互式运行

## 1. 头部信息

| 项目 | 内容 |
| ---- | ---- |
| 关联 Proposal | `docs/product/AXY-42-classroom-interactive-run/proposal.md`(version 1.2,status approved) |
| 设计执行人 | 属主窗口(AXY-42 树) |
| 创建时间 | 2026-12-14 |
| 状态 | 待开发 |

> **生命周期提示**:本文件仅用于编码阶段追踪;编码收束(plan_and_implement 收尾)经开发者确认成果后**删除本文件**,不入提交。

## 2. 复用与新建盘点

### 后端

| 模块 / 数据表 / Service / API | 处置 | 落点路径 | 理由 |
| ----------------------------- | ---- | -------- | ---- |
| `classroom_run_record` 表 | 复用+语义扩展 | `src/feature/classroom/infrastructure/db/classroom-schema.ts` | 记录字段体系复用(记录复用裁决);durationMs 改运行阶段墙钟口径 |
| `classroom_run_status` 枚举 | 修改(加法) | 同上 + 迁移(未生成) | +`terminated`;加法迁移由开发者 `db:generate` 生成 |
| `validation.ts` | 复用+新建契约 | `src/feature/classroom/validation.ts` | 交互契约组新增,终态词汇扩展 |
| `run.ts`(截断/滚动淘汰) | 复用 | `src/feature/classroom/application/usecases/run.ts` | 已终止记录写入复用截断与淘汰逻辑 |
| `piston-client.ts` | 退役(吸收常量) | `src/feature/classroom/infrastructure/piston-client.ts` | 一次性 HTTP 执行链路随通道统一退役;主文件名映射/限额常量/响应映射词汇由桥接层吸收 |
| 交互桥接适配器 | 新建(骨架已落) | `src/feature/classroom/infrastructure/interactive-bridge.ts` | Piston `/api/v2/connect` WS 客户端+瞬态会话注册表(ADR-0044) |
| 交互运行用例 | 新建(骨架已落) | `src/feature/classroom/application/usecases/interactive-run.ts` | 输入送达与终止落库写路径 |
| 端点族 | 新建+改版(壳已落) | `src/app/api/classroom/run/{,stream,input,terminate}/route.ts` | 统一通道契约;run 主端点响应由结果视图切至会话标识 |

### 前端

| 组件 / 布局 / 页面 | 处置 | 草稿条目 | 落点路径 | 理由 |
| ------------------ | ---- | -------- | -------- | ---- |
| `/classroom` 页面 | 复用 | 无 | `src/app/(app)/classroom/page.tsx` | 薄壳+客户端组合层不动 |
| `run-output-panel` | 小改(已落) | 无 | `.../presentation/components/run-output-panel.tsx` | 交互态渲染扩展(交错呈现/等待提示/输入入口) |
| 终止处置弹窗 | 新建(已落) | 无 | `.../presentation/components/terminate-confirm-dialog.tsx` | 复用 ui/alert-dialog 壳 |
| `draft-toolbar` | 复用不动 | 无 | `.../presentation/components/draft-toolbar.tsx` | `running` prop 语义经 store 收窄为发起中瞬态,组件不改 |
| `classroom-page-client` | 小改(待接线) | 无 | `.../presentation/components/classroom-page-client.tsx` | 弹窗挂载+离开提醒编排+交互面板接线 |
| store 交互编排 | 新建(壳已落) | — | `.../presentation/store.ts` | 三字段+三编排 |
| requests 交互族 | 新建(已落) | — | `.../requests.ts` | 发起/流/输入/终止四成员 |

## 3. 场景与契约映射表

| 场景编号 | 场景描述 | 后端签名 / 路径 | 前端组件 / 函数路径 | 测试用例路径 |
| -------- | -------- | --------------- | ------------------- | ------------ |
| S-01 | 基本流:运行→输入→输出继续→结束停用 | `startInteractiveRun` @ interactive-bridge.ts;`POST /api/classroom/run` | `runInteractive` @ store.ts;RunOutputPanel | interactive-bridge.test.ts;store-interactive.test.ts;run-output-panel-interactive.test.tsx;e2e 待实现波次补 |
| S-02 | 备选流:多次输入逐次送达 | `submitInput` @ interactive-bridge.ts;`POST /api/classroom/run/input` | `submitInteractiveInput` @ store.ts | interactive-bridge.test.ts(输入送达);store-interactive.test.ts |
| S-03 | 备选流:覆盖式重跑 | `terminateSession`/`terminateInteractiveSession` @ interactive-bridge.ts;`terminateInteractiveRun` @ interactive-run.ts | `runInteractive`(覆盖分支) | store-interactive.test.ts;classroom-run-interactive.test.ts(终止落库) |
| S-04 | 备选流:终止处置弹窗 | `terminateInteractiveRun` | TerminateConfirmDialog;`terminateInteractive` | terminate-confirm-dialog.test.tsx;store-interactive.test.ts |
| S-05 | 备选流:输入超限 | 契约切面复验(classroomRunInputMessageSchema) | `submitInteractiveInput`(本地拒发) | validation.test.ts;store-interactive.test.ts;classroom-run-interactive.test.ts |
| S-06 | 备选流:语言不支持 | 沿用 BR-02 入口判定 | 沿用 runNotice 编排 | validation.test.ts(存量) |
| S-07 | 备选流:运行中继续编辑 | 快照发起语义沿用 | 沿用 setContent 编排 | 存量 store.test.ts |
| S-08 | 备选流:等待提示切换 | `startInteractiveRun` 注入式空闲调度→waitingHint | awaitingHint prop→RunOutputPanel | interactive-bridge.test.ts;run-output-panel-interactive.test.tsx |
| S-09 | 异常流:超时终止 | 引擎 `run_cpu_time` 强制(ADR-0044) | 终态呈现 | 存量超时臂改造随通道统一 |
| S-10 | 异常流:通道异常 | `startInteractiveRun` 失败折算;流 onError | `runInteractive` 失败轻标记 | interactive-bridge.test.ts;store-interactive.test.ts |
| S-11 | 异常流:程序报错 | RE→stderr→已完成(沿用口径) | stderr 呈现沿用 | 存量 |
| S-12 | 异常流:输出超限 | 截断+标注(run.ts 复用) | 截断标注沿用 | 存量 run.test.ts |
| S-13 | 异常流:非运行阶段提交 | 非运行态拒绝 | inputEnabled false 入口停用 | run-output-panel-interactive.test.tsx |
| S-14 | 异常流:会话无效/越权 | 所有权校验(interactive-bridge) | — | classroom-run-interactive.test.ts |

## 4. 接口契约与数据模型变更

| 契约 / 模型文件路径 | 变更类型 | 变更摘要 | 迁移状态 |
| -------------------- | -------- | -------- | -------- |
| `src/feature/classroom/validation.ts` | 修改 | 终态+terminated;`CLASSROOM_INTERACTIVE_INPUT_MAX=2000`;`CLASSROOM_RUN_WALL_MAX_MS=60000`(建议值已确认);交互契约组(StartView/InputMessage/Terminate/StreamEvent/TranscriptItem) | 不适用 |
| `src/feature/classroom/infrastructure/db/classroom-schema.ts` | 修改 | pgEnum classroom_run_status +terminated | **未执行**(开发者 `npm run db:generate` 生成,加法迁移) |
| `src/config/routes.ts` | 修改 | +classroomRunStream/classroomRunInput/classroomRunTerminate | 不适用 |
| `src/share/locales/zh-CN/classroom.json` | 修改 | inputTooLong/awaiting/awaitingHint/terminated/inputLabel/inputSubmit/terminateDialog 组 | 不适用 |

## 5. TDD 脚手架状态确认(Checklist)

- [x] 测试用例已全部落盘;红基线=桥接 7 例+store 编排 8 例+端点 4 例(实现缺失型);契约锁定与组件呈现绿;无编译错误型红残留
- [x] 编译 / 类型检查通过(tsc 0 error;lint 0 error)
- [x] 业务逻辑为空:桥接/用例/store 编排为占位壳,无越权实现
- [x] 前端项目可编译渲染(既有页面不动,面板/弹窗骨架可渲染)
- [x] 前后端契约一致(requests 交互族与 validation 同源)
- [x] 覆盖度经开发者确认(日期:2026-12-14)

## 6. 开发任务拆解(Checklist)

### 后端(补全逻辑,让测试全绿)

- [x] T1 补全桥接适配器 `startInteractiveRun`/`subscribeEvents`/`submitInput`/`terminateSession`(WS 客户端+瞬态注册表+注入式空闲调度),使 interactive-bridge.test.ts 7 例由红变绿;实现前完成钉版镜像 `/api/v2/connect` 冒烟核实(TR-03)
- [x] T2 补全所有权校验入口 `submitInteractiveInput`/`terminateInteractiveSession` + 用例 `submitInteractiveRun`/`terminateInteractiveRun`(已终止记录写入复用滚动淘汰),使 classroom-run-interactive.test.ts 由红变绿(含终止滚动淘汰补充用例)
- [x] T3 运行主端点契约改版(POST run→`{sessionId}`)+ SSE stream 端点接线;退役一次性链路(executeOnPiston/runClassroomCode/piston-client 适配器及其测试),同步改造存量 classroom-run.test.ts 与 e2e classroom-run.spec.ts 为交互旅程(TR-09 清单)
- [x] T4 `db:generate` 生成枚举加法迁移(20261214145655,`ALTER TYPE ... ADD VALUE 'terminated'`)并经批准代跑 `db:migrate` 应用

### 前端(完善细节,对接契约)

- [x] T5 补全 store 交互编排 `runInteractive`/`submitInteractiveInput`/`terminateInteractive`(发起/订阅/覆盖式重跑/超限本地拒发/离开提醒),使 store-interactive.test.ts 8 例由红变绿
- [x] T6 `classroom-page-client` 接线:RunOutputPanel 交互 props、TerminateConfirmDialog 挂载、离开提醒编排(flushOnLeave 与终止处置串联;切换/离开拦截经 requestLeave 收口;运行按钮运行阶段保持可点承载覆盖式重跑 BR-09)
- [x] T7 e2e 关键旅程补齐(运行→输入→输出继续→结束停用;运行阶段重跑;切换弹窗终止),ARIA 锚与独立造号纪律对齐;webServer env 补 PISTON_URL 默认(与探活门控同源)

## 7. 开发者确认记录

| 轮次 | 日期 | 确认人 | 结论(确认 / 驳回 + 原因) |
| ---- | ---- | ------ | --------------------------- |
| 1 | 2026-12-14 | 海渝 | 确认(任务拆解 T1~T7 与脚手架状态确认;进入设计产出提交) |
| 2 | 2026-12-14 | 海渝 | 确认(波次计划批准;迁移生成与应用批准代跑;引擎限额部署面修正批准;通道复议维持 ADR-0044;引擎信号通道失效处置=方案一;四处测试桩/断言修订批准) |

## 8. 波内裁决与修订登记(2026-12-14)

- 引擎 signal 通道上游缺陷(`emit('signal')` vs `on('kill')` 事件名不配对,master 同病)实测确认;经裁决采方案一:终止=桥接立即关 WS+落已终止记录(用户层即时),底层进程由引擎墙钟兜底延迟回收(≤60s);ADR-0044 补已知限制条款。
- 测试桩/断言修订(经批准):①init 参数断言 compile_timeout 60000→10000(引擎配置值即单次请求上限,实测核实);②终止用例断言改关闭套接字语义;③端点终止桩补 ownerId(所有权比对在用例层);④越权用例回读按 codeId 作用域收口(共享 PG 并行隔离,既有接口测试同惯例)。
- 引擎与运行时对齐修订(收口期实测,待确认):⑤桥接 stdin 行语义——提交文本补换行结尾,空串即纯回车(引擎 `input()` 需换行结尾才返回),同步修订 submitInput 断言 data ""→"\n";⑥会话注册表挂载于 `node:util` 内建函数对象承载——Next dev(Turbopack)以 vm 上下文按路由隔离模块与全局(实测同进程、模块级 Map 与 globalThis 均不跨路由共享),内建实例经宿主 require 缓存跨上下文共享,生产构建模块图本就共享行为一致。
- e2e 适配:playwright webServer env 补 `PISTON_URL` 默认值(与 spec 探活门控同源);输入旅程用单行程序规避 CodeMirror fill 换行折行;stderr 分块多条目按容器断言收口;用例超时预算 60s。
- compose.dev.yaml:Piston env 限额配置(PISTON_RUN_TIMEOUT=60000/PISTON_RUN_CPU_TIME=10000/PISTON_COMPILE_TIMEOUT=10000/PISTON_REPO_URL)+ 包卷改外挂 external 卷 `studybuddy-piston-packages`;`.env` 补 `PISTON_URL=http://127.0.0.1:2000`(dev 面)。
- 遗留观察项:evictOldestRuns 直接单测随 run.ts 退役移除,淘汰行为由终止落库端点用例承载;生产部署清单须同步 Piston env 限额与 Node≥22 前置(ADR-0044)。
