# AXY-44 核心实现设计方案

> 承接 docs/product/AXY-44-ai-question-bank/proposal.md(v1.0 approved)。设计裁决:C-1 采纳单次调用+单事务整批;C-2 采纳 quiz_started 瞬态事件。命名:域 bank、工具组「出题」、工具 quiz_generate、事件 quiz_started/quiz_changed/quiz_failed。

## 1. 数据流向

```
链 A 出题入库(对话触发,汇入主干)
AiRail「出题」 → POST /api/chat → agent-service(模型生成)
  → quiz_generate 工具(凭据闭包) → adapters/bank.py post_json
  → POST /api/bank/questions【withSessionApiContract,zod 复验 BR-02/06/07/08/09】
  → service.createQuestions 单事务整批 insert(BR-03) → {ok,data}
  → ToolChunk(metadata 携 QUIZ_CHANGED_EVENT) → quiz 事件桥 → SSE
  → chat-stream 瞬态 part → ChatThread onData → bank store invalidateAll + AI 正文汇报
  (开始执行时桥先发 QUIZ_STARTED_EVENT;失败臂发 QUIZ_FAILED_EVENT,零入库)

链 B 清单浏览:bank 页 → store → requests → GET /api/bank/tree(分组索引)
  + GET /api/bank/questions?subject=&chapter= → queries → 表 → store

链 C 清除单题:QuestionItem → 页面通道 AlertDialog 二次确认(先例:calendar 页面口径)
  → DELETE /api/bank/questions/[id] → service 带属主条件单行删(BR-05) → store 失效
  (题库无 AI 删除工具,不经内网确认请求链)
```

## 2. 模块分工

### Next 侧(新建域 bank)

| 模块 | 落点 |
| --- | --- |
| bankQuestion 表 schema | src/feature/bank/infrastructure/db/bank-schema.ts;src/db/schema.ts 追加 |
| wire 契约+判定纯函数 | src/feature/bank/validation.ts |
| 读/写用例 | src/feature/bank/application/usecases/queries.ts、service.ts |
| 请求层/store/组件 | src/feature/bank/requests.ts、presentation/store.ts、presentation/components/(BankPageClient、BankNavTree、QuestionList、QuestionItem) |
| 页面薄壳+导航 | src/app/(app)/bank/page.tsx;ROUTES.bank;AppNavbar 追加 |
| 端点 | src/app/api/bank/tree/route.ts、questions/route.ts、questions/[id]/route.ts;API_ROUTES 追加 |
| 事件契约/消费 | src/share/ai/bank-events.ts;chat-stream.ts 注册三个瞬态 part |

### python 侧

| 模块 | 落点 |
| --- | --- |
| quiz_generate 工具(server_*) | agent-service/tool/server_quiz.py |
| 资源半边 | agent-service/adapters/bank.py |
| 事件桥(同构 calendar_events.py) | agent-service/quiz_events.py;app.py 装配 |
| 注册表 | tool/registry.py 注册 quiz_generate 工厂 |
| 工具组种子 | 迁移插 tool 表「出题」工具组+工具行(两段式上线) |

复用不改:withSessionApiContract、next_client、credential_holder、calendar 两段式先例、chat-stream 分发框架。

## 3. 调用链主线

- 前端:`(app)/bank/page.tsx`(薄壳)→ BankPageClient → store(loadTree/loadQuestions/removeQuestion)→ requests(fetchBankTree/fetchBankQuestions/confirmQuestionDelete)→ API_ROUTES 端点 → queries/service → bankQuestion 表
- 后端:quiz_generate → adapters.bank.create_questions(cookie 透传)→ POST /api/bank/questions → service.createQuestions(zod 校验→单事务 insert→返回数量)→ ToolChunk 回执 → 事件桥 CUSTOM → chat-stream

## 4. 错误传播

| 失败类 | 传播路径 | 终点呈现 |
| --- | --- | --- |
| 校验失败(BR-02/06/07/08/09) | 端点 `{ok:false,error}` → 工具失败臂 → ToolChunk 失败文本 + QUIZ_FAILED_EVENT | 对话内「出题未完成」提示;零入库 |
| 越权(BR-01/05) | UNAUTHORIZED/NOT_FOUND → 同上;页面判别联合 | 对话提示;页面错误提示 |
| 下游异常(模型中断/服务不可达) | 对话流失败呈现,未达写端点 | 对话内提示;零入库 |
| 事务失败 | 整批回滚 → `{ok:false}` → 失败臂 → EV-03 | 同校验失败 |

## 5. 设计裁决记录

| ID | 裁决 | 提出者确认 |
| --- | --- | --- |
| D-09(C-1) | 单次工具调用全量入参(≤50 题)+端点单事务整批 insert;验证期实测容量,超限回流备选 | 2026-12-17 |
| D-10(C-2) | 事件桥发 quiz_started 瞬态事件,对话内「出题中」提示 | 2026-12-17 |
| D-11 | 布局蓝本:studybuddyui/layouts/bank-page-layout(侧树 240px+顶部通栏 64px+列表) | 2026-12-17 |
