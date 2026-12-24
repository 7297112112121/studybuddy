# 核心实现设计方案: AXY-51 批改业务绑定

> 状态:门二已确认(2026-12-18)。上游 proposal:docs/product/AXY-51-grading-agent-binding/proposal.md(v1.0 approved)。本文为 product_design 允许的第二份设计产物文档,随设计产出一并提交;实现细节以本文+契约代码为真源。

## 1. 数据流向

### 1.1 管理端(绑定读/写)

- 读:`GET /api/admin/grading-binding`(无动态段,平台级单行)→ `readGradingBinding` → 读 `grading_binding` 单行 + `agent_publish_state` 发布态 + agent 元数据(名称)合并 → 视图 `{state: "unbound" | "bound" | "invalid", agentId?, agentName?}`。失效为**读面运行时推定**(绑定行指向 agent 不存在或 published=false → invalid,不回写,proposal BR-04/A-3)。
- 写:`PUT /api/admin/grading-binding {agentId}`(前端确认弹窗为前置交互)→ `withAdminApiContract` → `setGradingBinding`:
  - BR-01 校验:目标 agent 存在且 published=true(清单源=既有发布可见性查询语义,proposal D-02 全平台不分属主);违反回 INVALID_TARGET。
  - BR-02:单行 upsert 原子写(后到覆盖);pino 留痕(EV-01:operatorId/agentId)。
  - 成功回同款视图。

### 1.2 学生批改链(仅三处改造,余不变)

1. `gradeShortAnswer` 步骤③替换:读绑定单行 → 无行 / 失效推定不通过 / 绑定 agent 模型未绑(`getAgentModelConfig` 回 null,防御臂)→ 统一 `AI_GRADING_FAILED`(D-04/C-3 同码同面);有效 → `getAgentModelConfig(boundAgentId)`(纯 Next 本库查询,零新增 agent-service 往返,proposal 附录 8.1)。
2. `gradeShortAnswerViaAgent` 载荷增 `agent_id`(绑定 agent id),`chat_model_config` 改携绑定 agent 的模型配置;回执 schema 不变。
3. python `/grading`:载荷增 `agent_id`;模型构造路径不变(resolve_credential → CredentialFactory → get_chat_model_class);读 agent 本体 `system_prompt`(框架存储,python 属主);批改消息 = system_prompt(若有)+ 批改任务指令 + JSON 输出契约(**契约随任务注入,非独立固定提示词通道**,TR-01 兜底)→ 单次生成 → 解析 → 回 points;`_GRADING_PROMPT_TEMPLATE` 删除(D-05 退役)。
4. Next 侧 `normalizeGradingPoints` → `deriveShortAnswerVerdict` → 单事务落定全不变;EV-02 留痕(userId/questionId/agentId)。

## 2. 模块分工

| 模块 | 处置 | 落点 |
| ---- | ---- | ---- |
| agent-publish 域 | 扩展 | `infrastructure/db`:`grading_binding` 表 schema;`application/usecases/queries.ts`:`readGradingBinding`(读+失效推定);`service.ts`:`setGradingBinding`(BR-01/BR-02);`validation.ts`:读写契约 schema;`error.ts`:INVALID_TARGET |
| practice 域 | 修改 | `service.ts` gradeShortAnswer 步骤③;messages 文案强化(AC-4);错误码不新增 |
| share/ai | 修改 | `agent-client.ts` gradeShortAnswerViaAgent 载荷;回执 schema 不变 |
| agent-service | 修改 | `grading.py`:GradingRequest 增 agent_id、system_prompt 读取、消息组装、删固定模板 |
| admin 前端 | 新建 | `GradingBindingSection`(AgentManagerPanel 新区段,复用 AlertDialog/区段容器模式);admin 侧 store/requests 绑定切片;`src/config/routes.ts` 增词汇(**同步 tests/unit/config/api-routes.test.ts**,TR-03) |
| 端点 | 新建 | `src/app/api/admin/grading-binding/route.ts` GET/PUT(端点壳纪律) |

## 3. 调用链

- 前端主线:GradingBindingSection(选择 + AlertDialog 确认)→ store action → requests(fetchAdminGradingBinding/fetchAdminSetGradingBinding)→ GET/PUT 端点 → setGradingBinding → 单行 upsert → 视图回写 → 区段重渲染。
- 后端批改主线:practice grade 路由 → gradeShortAnswer → readGradingBinding(失效推定)→ getAgentModelConfig → gradeShortAnswerViaAgent → python /grading(system_prompt+任务+契约 → 单次生成 → 解析)→ normalizeGradingPoints → deriveShortAnswerVerdict → 单事务落定。

## 4. 错误传播

| 失败类 | 传播路径 | 终点 |
| ---- | ---- | ---- |
| zod 校验失败 | 端点壳统一契约 400 | 区段失败条 |
| BR-01 违反(未发布/已删/不存在) | INVALID_TARGET | 区段提示「该 agent 不可绑定(未发布或已删除)」 |
| 非管理员写 | withAdminApiContract 权限臂 | 统一权限面 |
| 批改链全部失败(无绑定/失效/模型未绑/python 503/422/输出不合规) | 归一 AI_GRADING_FAILED 503(BR-05 不落定不变) | 学生侧文案强化「批改暂不可用,已保留作答,可稍后重试」 |
| 管理端装载失败 | 区段装载失败态 | 失败条+重试(沿用既有模式) |

## 5. 关键裁决记录

- GD-01:/grading 载荷增 agent_id,python 读 agent 本体 system_prompt 组消息;模型构造仍走 chat_model_config(Next 侧 getAgentModelConfig 解析绑定 agent 的模型绑定)。批改保留 AXY-46 轻量单次通道裁决(D-06 不重开);「按绑定 agent 执行」= 绑定 agent 的 systemPrompt+模型绑定驱动批改行为。
- GD-02:绑定端点平台级单行 GET/PUT /api/admin/grading-binding,无动态段。
- GD-03:失效推定在读面,不回写、不自动解绑;批改失败全部归一 AI_GRADING_FAILED 同码(前端零新增错误分支)。
- GD-04:AC-4 重试语义=重试按重试时刻绑定(C-1);学生侧契约不区分失效原因(D-04)。

## 6. 实现注意事项(承接 proposal 附录 3.4/TR)

- drizzle 1.0 RC:schema 增表先加载 drizzle 技能,迁移由开发者执行(设计期不跑 SQL)。
- python 侧读 agent 本体与消息组装的实现,编码前以 agentscope-skill 核对 2.0.12 实装 API(框架存储读取面)。
- routes.ts 触碰同步 api-routes.test.ts(TR-03);新编排文件随实现补单测防 Stryker 增量分母拖红(TR-04)。
- barrel 纪律:agent-publish 域若含 server 侧导出,前端组件不经 barrel 引入(晋级教训)。
