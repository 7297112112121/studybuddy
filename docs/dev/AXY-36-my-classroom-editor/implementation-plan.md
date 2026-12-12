# 实施计划 —— AXY-36 我的课堂编辑器

## 1. 头部信息

| 项目 | 内容 |
| ---- | ---- |
| 关联 Proposal | `docs/product/AXY-36-my-classroom-editor/proposal.md`（version 1.1，status approved） |
| 设计执行人 | 海渝（属主窗口会话） |
| 创建时间 | 2026-12-13 |
| 状态 | 开发中(计划经开发者确认 2026-12-13) |

> **生命周期提示**：本文件仅用于编码阶段追踪；编码收束（plan_and_implement 收尾）经开发者确认成果后**删除本文件**，不入提交。

## 2. 复用与新建盘点

### 后端

| 模块 / 数据表 / Service / API | 处置 | 落点路径 | 理由 |
| ----------------------------- | ---- | -------- | ---- |
| `withSessionApiContract` / `respondWith` | 复用 | `src/app/api/contract.ts` | 会话守卫/复验/错误翻译切面与 calendar 同构 |
| `requestContractResult` | 复用 | `src/share/api/contract.ts` | 客户端统一请求+响应复验基座 |
| `ApiErrorCode` 码表 | 复用（零变更） | `src/config/error.ts` | INVALID_INPUT 字段级错误已覆盖超限/枚举 |
| Better Auth 会话 | 复用 | `src/feature/auth` | user_id 作用域唯一身份源 |
| Drizzle 基座 | 复用 | `src/db` | 本树为 migrations 属主窗口 |
| classroom_drafts 域 | 新建 | `src/feature/classroom/` | 六域 barrel 无草稿表,照 calendar 四层建制 |

### 前端

| 组件 / 布局 / 页面 | 处置 | 草稿条目 | 落点路径 | 理由 |
| ------------------ | ---- | -------- | -------- | ---- |
| `(app)` 壳+AppNavbar | 小改 | 无 | `src/app/(app)/_shell/AppNavbar.tsx` | NAV_ITEMS 追加"我的课堂"段位+shell.json 词条 |
| routes.ts 条目 | 小改 | 无 | `src/config/routes.ts` | ROUTES.classroom+API_ROUTES.classroomDraft(属主窗口) |
| UI 基件 | 复用 | 无 | `src/components/ui` | 横切冻结区不新增基件 |
| 语言选择器/工具条 | 新建 | 无(全部直建,经开发者确认 2026-12-13) | `src/feature/classroom/presentation/components/` | ui/ 无 select;可视自由度低不走草稿技能 |
| DraftEditor 容器 | 新建 | 无 | 同上 | ADR-0042 薄容器,不引包装器 |
| 草稿页 | 新建 | 无 | `src/app/(app)/classroom/page.tsx` | 全高单编辑区,结构过简不走 layout-draft |

## 3. 场景与契约映射表

| 场景编号 | 场景描述 | 后端签名/路径 | 前端组件/函数路径 | 对应测试路径 |
| -------- | -------- | ------------ | ----------------- | ------------ |
| B-0 | 基本:进入→恢复→书写→防抖保存→离开 flush | `getClassroomDraft`/`saveClassroomDraft` @ `application/usecases/` | `store.ts` 五编排+`auto-save.ts`+`page.tsx` 装配 | `tests/endpoint/classroom-draft.test.ts`、`tests/unit/feature/classroom/presentation/store.test.ts`、`auto-save.test.ts` |
| A-1 | 空态首写(记录不存在,默认 python) | GET 返回 null | `store.hydrate` 空态分支+`draft-empty-hint.tsx` | endpoint GET 空态例+store hydrate 空态例+`empty-hint.test.tsx` |
| A-2 | 切换语言即时保存 | PUT(内容+新语言) | `store.setLanguage`+`draft-toolbar.tsx` | endpoint 覆盖例+store setLanguage 两例+toolbar 切换例 |
| A-3 | 手动保存按钮 | PUT | `store.saveNow`+`draft-toolbar.tsx` | toolbar onSave 例+store saveNow 例 |
| A-4 | 保存失败静默重试(内容不丢) | SAVE_FAILED 判别联合 | `store.saveNow/flushOnLeave` 失败分支 | store 失败例+flushOnLeave 失败半例 |
| A-5 | 离开 flush 失败停留原页+轻量错误标记 | PUT | `store.flushOnLeave`+`draft-toolbar.tsx` 错误标记+`page.tsx` 拦截装配 | store flushOnLeave 例+auto-save flush 取消例+toolbar alert 例 |
| A-6 | 64KB 超限拒收(BR-05) | INVALID_INPUT fieldErrors.content | `store` lastError=limit | validation 边界例+endpoint 超限例+store limit 例 |
| E-1 | 读取失败错误态+重试 | LOAD_FAILED | `store.hydrate` 失败分支+`page.tsx` 错误态 | store hydrate 失败重试例 |
| E-2 | 未登录双层拦截 | 切面 UNAUTHORIZED | `(app)` 守卫(既有) | endpoint UNAUTHORIZED 两例 |
| — | 并发/重复提交复核项 | upsert onConflict | `store` in-flight 合并 | endpoint 覆盖自转单行例+store in-flight 例 |
| — | AC-2 装配契约(ADR-0042) | — | `editor-extensions.ts` | `editor-extensions.test.ts` |

## 4. 接口契约与数据模型变更

| 契约/模型文件路径 | 变更类型 | 变更摘要 | 迁移状态 |
| ----------------- | -------- | -------- | -------- |
| `src/feature/classroom/infrastructure/db/classroom-schema.ts` | 新建 | classroom_draft 表(user_id PK 1:1、content 可空 text、language pgEnum、updatedAt)+classroom_language 枚举 | 未执行(开发者跑 db:generate+db:migrate,库 studybuddy_w4) |
| `src/db/schema.ts` | 修改 | barrel 追加 classroom-schema 导出 | 不适用 |
| `src/feature/classroom/validation.ts` | 新建 | CLASSROOM_LANGUAGES/CLASSROOM_CONTENT_MAX=65536/入参与视图 wire 契约(业务语义项 C-3/C-4 已随 proposal 批准定案) | 不适用 |
| `src/config/routes.ts` | 修改 | ROUTES.classroom+API_ROUTES.classroomDraft | 不适用 |
| `src/feature/classroom/requests.ts` | 新建 | fetchClassroomDraft/putClassroomDraft | 不适用 |
| `src/app/api/classroom/draft/route.ts` | 新建 | GET/PUT 契约切面壳 | 不适用 |
| `src/share/locales/zh-CN/classroom.json`、`shell.json` | 新建/修改 | classroom 命名空间+nav.classroom 词条 | 不适用 |

## 5. TDD 脚手架状态确认(Checklist)

- [x] 测试用例全部落盘且运行呈全红:单测轨 31 红(断言失败/NOT_IMPLEMENTED 型,零编译错红)+接口轨 8 红;**例外说明**:validation.test.ts 12 例设计期即绿(validation.ts 即契约交付物,非跳红);未登录拦截 2 例绿(切面既有实现);空壳负空间断言 2 例绿(结构性负断言,良性)
- [x] 编译/类型检查通过(`npm run type-check` ✓,含 typedRoutes 端点校验)
- [x] 业务逻辑为空:usecases/组件/store/auto-save 均壳占位,无越权实现
- [x] 前端项目可编译渲染(page 骨架装配完成,store 壳无副作用)
- [x] 前后端契约一致(requests.ts 与 validation/route 签名同源,type-check 收口)
- [x] 覆盖度经开发者确认(日期:2026-12-13)
- [ ] 迁移生成与应用(开发者执行;当前接口轨 2 例因表不存在而红,迁移后红因收敛为实现缺失型)

## 6. 开发任务拆解(Checklist)

> 任务粒度=让一组测试靶由红变绿;严禁改测试断言语义,缺陷回流 product_design。

### 后端(补全逻辑,让测试全绿)

- [ ] T1 开发者执行迁移:`npm run db:generate`(生成 classroom_draft SQL 入库评审)+`npm run db:migrate`(应用至 studybuddy_w4)——解除接口轨表不存在红
- [ ] T2 补全 `getClassroomDraft`(infrastructure 仓库单行查询,updatedAt 转 ISO),使 endpoint GET 靶绿
- [ ] T3 补全 `saveClassroomDraft`(upsert onConflict 覆盖+updatedAt 置当前),使 endpoint PUT 靶绿(覆盖自转/空内容/字段级校验红全收敛)

### 前端(完善细节,对接契约)

- [ ] T4 补全 store 五编排(hydrate 空态默认/setContent 置脏/setLanguage 即存回退/saveNow in-flight 合并与 limit 映射/flushOnLeave),使 store.test 由红变绿
- [ ] T5 补全 auto-save 控制器(防抖合并+flush 取消),使 auto-save.test 由红变绿
- [ ] T6 补全 languageExtension 四档装配(实装源码核对,ADR-0042 风险项),使 editor-extensions.test 由红变绿
- [ ] T7 补全 DraftToolbar(选择器/保存按钮/saving 禁用/alert 标记),使 toolbar.test 由红变绿
- [ ] T8 补全 DraftEmptyHint(引导文案,无点击门槛),使 empty-hint.test 由红变绿
- [ ] T9 补全 DraftEditor 容器(EditorView 挂载/同步/销毁,仅客户端)+page 装配收口(防抖接线/应用内离开 flush 失败停留/读取失败态重试/空态条件呈现)
- [ ] T10 更新 AppNavbar.test 断言为三段位(**既有测试断言变更,已在本计划声明**);shell 词条/nav 高亮随 T7 验证
- [ ] T11 e2e/classroom-editor.spec.ts 关键旅程(空态→书写→保存→新 context 重登恢复→离开 flush;真依赖、每例造号、ARIA 断言锚——e2e 纪律)
- [ ] T12 收口:lint+type-check+lint:circular(barrel 追加后必跑);禁全量测试,只跑本域靶与既有受影响靶(AppNavbar.test)

## 7. 开发者确认记录

| 轮次 | 日期 | 确认人 | 结论(确认/驳回+原因) |
| ---- | ---- | ------ | --------------------- |
| 1 | 2026-12-13 | 海渝 | 确认;交接 plan_and_implement 按波次 TDD 落地 |
