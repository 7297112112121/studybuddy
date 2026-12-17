# 核心实现设计方案:AXY-46 主观题练习

> product_design 第 3 步产物(2026-12-17 开发者确认)。设计真源:proposal v1.0(D-01~D-06,未决项 C-6/C-7/C-8 已随设计裁定:轻量批改端点/loading 占位/作答上限 1000);组件蓝本 studybuddyui/components/practice-question-card-subjective。

## 1. 数据流向(批改写链,全题型混合轮)

```
练习页简答题卡(提交批改)
  ▼ practice store:answering → grading(等待占位,作答保留)
  ▼ requests.ts gradeAnswer → POST /api/practice/grade
  ▼ 端点壳 withSessionApiContract(会话校验 + zod 复验 + 错误归一)
  ▼ service.gradeShortAnswer:
     ① 题目守卫:属主 + 在库 + 简答题型(不在库归一 NOT_FOUND,不泄露存在性)
     ② 轮守卫:已完成轮拒;同题已判定拒(BR-06)
     ③ 模型配置:getChatSessionModelConfig(最新创建 agent)(复用;缺失折算 AI_GRADING_FAILED,与 AC-5 同面呈现)
     ④ AI 批改:agent-client.gradeAnswer → agent-service POST /grading(事务外,失败零落定)
        python:resolve_credential → CredentialFactory → model(框架运行时模式)→
        逐点批改提示词(D-05 单一档)→ 结构化输出 points[](pydantic 仅 AI 协议面)
     ⑤ Next 侧 deriveShortAnswerVerdict(points) 纯函数推导三值
        (全部答上=correct / 部分=partial / 全未答=wrong;不信任 python 判定标签)
     ⑥ 单事务落定:进度行 answered 追加 {questionId, result, points?}(jsonb,续作
        回显逐点点评,AC-3)+ skipped 移除 + partial/wrong 写错题记录(新列
        keyPoints 快照 / aiResult / missedKeyPoints,BR-04)+ 完成检测(全题型,BR-08)
  ▼ 回执 {questionId, result, points, status} → store graded → 批改回执卡呈现
```

读链零新增:题目清单/进度复用既有端点(题库读载荷已含 keyPoints)。

## 2. 模块分工

### Next 侧

| # | 模块 | 处置 | 职责边界 |
| - | ---- | ---- | -------- |
| 1 | src/config/routes.ts | 修改 | 新增 practiceGrade 词汇;同步 api-routes/routes 锁定测试 |
| 2 | src/app/api/practice/grade/route.ts | 新建 | 端点壳,业务零内联 |
| 3 | src/feature/practice/validation.ts | 修改 | PRACTICE_GRADING_RESULTS(correct/partial/wrong,旧二值为子集);PRACTICE_SUBJECTIVE_ANSWER_MAX=1000(C-8);批改提交/回执 wire 契约(含逐点 points[]);answered 条目可选 points |
| 4 | src/feature/practice/domain/grading.ts | 新建 | deriveShortAnswerVerdict 三值推导纯函数 + 点列规整(变异测试主对象) |
| 5 | src/feature/practice/application/usecases/service.ts | 修改 | gradeShortAnswer 用例(①~⑥);startPractice/完成口径扩全题型(BR-02/07/08) |
| 6 | src/feature/practice/infrastructure/db/practice-schema.ts | 修改 | 错题记录增三列 keyPoints/aiResult/missedKeyPoints;进度表零 DDL |
| 7 | src/feature/practice/requests.ts | 修改 | gradeAnswer 请求与响应复验 |
| 8 | src/feature/practice/presentation/store.ts | 修改 | 取消简答过滤;批改状态机(answering/grading/graded/failed) |
| 9 | src/feature/practice/presentation/components/ | 修改 | QuestionCard 简答变体 + JudgmentFeedback 批改回执 + PendingCard;蓝本=草稿条目 |
| 10 | src/share/ai/agent-client.ts | 修改 | 新增 gradeAnswer(POST /grading,Cookie 透传,chat_model_config JSON 零镜像形) |

### python 侧(agent-service)

| # | 模块 | 处置 | 职责边界 |
| - | ---- | ---- | -------- |
| 11 | agent-service/grading.py | 新建 | 批改端点:复用 _authenticated_user_id 依赖;凭据解析→模型构造(框架运行时模式,agentscope/app/_service/_model.py:45-72 同款);逐点批改提示词 + 结构化解析(pydantic 仅 AI 协议面);解析不合规归一 422 |
| 12 | agent-service/app.py | 修改 | 批改路由挂载到 create_app 返回的 FastAPI 实例(实装源码已核实返回型) |

### 复用对接(零改动)

model-config getChatSessionModelConfig、bank 读载荷(keyPoints)、withSessionApiContract、store 居中、ui/textarea、practice 既有端点与进度/错题表。

## 3. 调用链

- 前端:QuestionCard 提交批改 → store.gradeAnswer(状态机推进)→ requests.gradeAnswer → practiceGrade 端点 → service.gradeShortAnswer → 回执视图 → store graded → JudgmentFeedback 批改回执(逐点列表)
- 后端:grade 端点壳 → gradeShortAnswer(守卫→配置→AI 调用→推导→事务落定)→ agent-client.gradeAnswer(httpx 唯一发起,ADR-0038)→ agent-service /grading → 模型单次生成 → 结构化回执

## 4. 错误传播

| 失败类 | 传播路径 | 终点呈现 |
| ------ | -------- | -------- |
| 校验失败(空作答/超 1000/非法 questionId) | 契约切面 400 INVALID_INPUT | 前端表单校验拦截为主,端点兜底行内提示 |
| 业务冲突(重复批改/已完成轮/题目不在库) | PRACTICE_ALREADY_JUDGED / PRACTICE_ROUND_COMPLETED / NOT_FOUND | 行内提示,与客观题同形 |
| AI 批改失败(超时/网络/输出不合规/配置缺失) | python 503/422 → Next 归一 AI_GRADING_FAILED(practice 域错误码新增) | 失败落态:作答保留 +「批改未返回,请重试」卡(BR-05,进度与错题零落定) |
| 权限拒绝 | withSessionApiContract 归一 401/404 | 通用未授权呈现 |

原子性边界:AI 调用在事务外;落定单事务(进度+错题),失败整事务回滚(与客观题 TR-01 同款)。

## 5. 设计期裁定记录(未决项闭合)

| 未决项 | 裁定 | 提请方 |
| ------ | ---- | ------ |
| C-6 批改通道形态 | agent-service 轻量批改端点(FastAPI 自定义路由,非会话流) | 提出者(2026-12-17) |
| C-7 等待态反馈 | 提交按钮 loading + 「批改中」占位卡,回执一次性呈现 | 提出者(2026-12-17) |
| C-8 作答上限 | 1000 字(PRACTICE_SUBJECTIVE_ANSWER_MAX) | 提出者(2026-12-17) |
| 批改模型来源 | 最新创建 agent 绑定的模型配置(chat 域默认约定同款) | 提出者(2026-12-17) |
| 技术负债:批改模型来源 | 默认约定为过渡态,后续补管理员配置批改 AI 调用 | 开发者(2026-12-17) |
