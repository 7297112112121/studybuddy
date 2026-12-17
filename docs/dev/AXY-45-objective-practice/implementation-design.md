# AXY-45 客观题练习 · 核心实现设计方案

> 承载 product_design 第 3 步产出(proposal v1.1 已批准;裁决 D-01~D-08 全部回填 proposal)。
> 硬约束:判定零 AI 依赖;迁移由开发者执行;契约与规则真源见 proposal 第 5 节。

## 一、数据流向

```
题库读面(复用,含答案 D-07)
  GET /api/bank/questions → fetchBankQuestions → practice store.questions(含 answer)

练习进度与判定(新域)
  选章进入:GET /api/practice/progress → store.progress(无记录/已完成 → 呈现开始入口)
  开始练习:POST /api/practice/start → service 开/续/重置进度行 → 返回进度视图 → 逐题渲染
  提交作答:客户端 domain 纯函数即时判定(D-07,零等待呈现) — 并行 →
    POST /api/practice/answer → 服务端以题库答案复核判定(BR-03) → 单事务:
      upsert 进度行(单行后写覆盖 D-08)+ 答错插错题记录(BR-06)→ 返回判定结果+正确答案+轮状态
    → store 落定(服务端结果为准)→ 对错呈现(BR-04 之后锁定选项)
  跳题:POST /api/practice/skip → 进度行 skipped 追加 → 导航列表着色
  判定完成:answer 事务内检测「已答 ∩ 在库题 == 全部题」→ status=completed(EV-03)→ 完成态
  再进:completed 后 GET progress → 呈现新一轮入口 → start 重置单行(BR-08,上轮不带入)
  删题联动(BR-11):进度行不物理清洗;读面以「题目在库」过滤呈现,完成判定按在库题计算;
    对已删题提交 → NOT_FOUND
```

## 二、模块分工

| 处置 | 模块 | 落点 | 职责 |
| ---- | ---- | ---- | ---- |
| 新建 | practice 域四层 | `src/feature/practice/` | index barrel / validation(wire 契约+判定取值约束)/ domain/judging(判定纯函数,变异主对象)/ usecases(queries 读进度、service 写:start/answer/skip)/ infrastructure/db/practice-schema(两表)/ requests / presentation(store + components) |
| 新建 | 端点壳 ×4 | `src/app/api/practice/{progress,start,answer,skip}/route.ts` | withSessionApiContract 薄壳,业务全在 service |
| 新建 | 页面薄壳 | `src/app/(app)/practice/page.tsx` | 渲染 presentation |
| 新建 | 两表 | practiceProgress(userId+subject+chapter 业务唯一)、practiceWrongRecord(逐次追加) | 经 `src/db/schema.ts` barrel 对外;迁移由开发者执行 |
| 复用 | bank 读面 | fetchBankQuestions / bankQuestionViewSchema | 练习题目与答案来源,bank 域零改动;server 侧 service 经 barrel 直读 bankQuestion 表 |
| 复用 | 端点壳/错误码/store 样板/i18n/静态锁定测试 | contract.ts、config/error、bank store 先例、locales/practice.json(新) | 对接方式同 bank 域 |
| 修改 | routes.ts | ROUTES.practice + API_ROUTES ×4 | 同步 api-routes.test.ts 与 routes.test.ts |
| 蓝本 | 草稿条目 | studybuddyui/layouts/practice-page-layout、components/practice-question-card | 前端骨架的设计蓝本(结构/状态/动效规格) |

## 三、调用链

前端主线:`PracticePageClient` → `usePracticeStore.loadScope(subject, chapter)`(并行:fetchBankQuestions + loadProgress)→ 渲染题目卡 → 选项点选(store 暂存)→ `submitAnswer` → 即时本地判定呈现反馈(不落定)→ `requests.submitAnswer` → 端点 → 成功:落定+锁定+导航着色(+答错写错题记录回执);失败:保留所选落重试态(AC-5)。跳题/导航跳转/新一轮入口同 store 编排。

后端主线:`POST /api/practice/answer` → withSessionApiContract(zod 复验)→ `service.submitAnswer(userId, input)`:
1. 读 bankQuestion(id+userId+subject+chapter 校验在库,不在 → NOT_FOUND)
2. `domain/judging` 复核判定
3. 单事务:读进度行(completed → CONFLICT;无 → 视为进行中)→ upsert answered 追加、skipped 移除该题 → 答错插 practiceWrongRecord → 完成检测 → 返回 `{result, correctAnswer, status}`

## 四、错误传播

| 失败类 | 传播路径 | 终点呈现 |
| ---- | ---- | ---- |
| 入参校验失败 | zod 在契约切面拒绝 → 判别联合错误码 | store 失败落态 → 界面重试提示(AC-5 形态) |
| 题目不在库/已删 | service NOT_FOUND → 判别联合 | 该题从本轮呈现中移除(BR-11),提示后跳下一题 |
| 业务冲突(已完成轮重复判定 BR-04、completed 后提交) | service CONFLICT → 判别联合 | 界面呈现完成态/不可重判提示 |
| 空章开始练习 | service 拒绝(BR-09) | 空态指引「先让 AI 出题」(AC-4) |
| 权限拒绝 | 契约切面 UNAUTHORIZED | 失败分支策略跳登录(既有机制) |
| 事务/网络失败 | 事务回滚零残留(TR-01);fetch reject 归一契约码 | 保留所选+重试按钮(BR-05),进度与错题记录零变更 |
