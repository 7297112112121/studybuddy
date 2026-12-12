# dispatch 业务规则

AI 会话进入本域开发前必读;全局纪律见根 AGENTS.md。

- 端点与 wire 契约:单一真源为 `src/feature/dispatch/validation.ts`;端点清单(实现于 `src/feature/dispatch/requests.ts`):
  - GET `/api/admin/dispatch-rules?agentId=` —— 列指定 agent 的投送规则清单(agentId 过滤)
  - POST `/api/admin/dispatch-rules` —— 创建规则,回 `{id}`;`enabled` 缺省 false(缺省保存为停用)
  - PATCH `/api/admin/dispatch-rules/:ruleId` —— 部分更新语义(PATCH)
  - PUT `/api/admin/dispatch-rules/:ruleId/enabled` —— 启停,经风险确认(BR-3),成功无载荷
  - DELETE `/api/admin/dispatch-rules/:ruleId` —— 删除,成功无载荷
  - 界限:`DISPATCH_CONTENT_MAX=2000`、`DISPATCH_NAME_MAX=50`、时刻正则 `/^([01]\d|2[0-3]):[0-5]\d$/`、weekday 0-6(0=周日)、dayOfMonth 1-31;形态 `once/daily/weekly/monthly` 字段互斥(once→onceAt;daily→time;weekly→time+weekday;monthly→time+dayOfMonth,非本形态字段携带即 exclusiveField,BR-4);动作二选 `greet`(主动开口)/`report`(静默执行后汇报,contentText 兼任任务指令)
- 数据表:`dispatch_rule`、`user_schedule_sync`;表结构属主 `src/feature/dispatch/infrastructure/db/dispatch-rule-schema.ts`(本表以框架 agent id 为键、不设外键;schedule 真值在框架存储,簿记表持 ruleId+userId→scheduleId 映射供对账收敛 TR-02)
- 错误码(`src/feature/dispatch/error.ts`):`DISPATCH_RULE_MISSING`(规则不存在,404)、`DISPATCH_AGENT_UNAVAILABLE`(目标 agent 缺失或未发布,BR-2,404)、`DISPATCH_SCHEDULE_UNAVAILABLE`(框架调度通道不可达,E-1,503)
- 本域特有纪律与技术债:
  - ADR-0034:定时投送规则是 Next 侧业务数据,python 服务无持久层
  - 会话建立即打标开通(S-4);启停均为经确认的动作(BR-3);定时形态字段互斥完整(BR-4/BR-8)
  - cron 折算归域内纯函数,按 Asia/Shanghai 墙上时刻折算(见 schema 注释)
- 未决项:未发现
