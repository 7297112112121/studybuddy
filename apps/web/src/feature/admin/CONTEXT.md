# admin 业务规则

AI 会话进入本域开发前必读;全局纪律见根 AGENTS.md。

- 端点与 wire 契约:单一真源为 `src/feature/admin/validation.ts`;端点清单(路径见 `src/config/routes.ts`,实现于 `src/feature/admin/requests.ts`):
  - GET `/api/admin/agents` —— 列平台 agent 清单,响应按 `adminAgentViewsSchema` 复验
  - POST `/api/admin/agents` —— 创建 agent(一步填全,可选字段留空走框架出厂默认),回 `{id}`
  - PATCH `/api/admin/agents/:agentId` —— 整表单全量提交,chatConfig 提交即整组替换,`modelConfigId` 必填
  - DELETE `/api/admin/agents/:agentId` —— 框架级联删全部会话,Next 侧行随链清理
  - 界限:`ADMIN_AGENT_NAME_MAX=50`、`ADMIN_AGENT_SYSTEM_PROMPT_MAX=8000`、`ADMIN_AGENT_TEMPLATE_MAX=20000`;框架镜像界限 `CONTEXT_TRIGGER_RATIO_MAX=0.9`(开下界)、`CONTEXT_RESERVE_RATIO_MAX=0.9`(开区间)、`CONTEXT_BUFFER_RATIO_MAX=1`(闭区间)、`REACT_GRACE_ITERS_MIN=1`、`REACT_MAX_ITERS_MIN=1`、`CONTEXT_TOOL_RESULT_LIMIT_MIN=0`;superRefine 约束 reserveRatio < triggerRatio、invitable 时 inviteDescription 非空
- 数据表:本域无独立表;modelConfigId 绑定与 published 状态经其他域绑定/状态表合并入 `adminAgentViewSchema`
- 错误码:无独立错误码文件;复用公共码 `src/config/error.ts`:`INVALID_INPUT/UNAUTHORIZED/FORBIDDEN/NOT_FOUND/SAVE_FAILED/LOAD_FAILED`
- 本域特有纪律与技术债:
  - ADR-0029 AgentScope:模型接入经 Credential 配置禁止硬编码;python 半边 adminListAgents 透出 chatConfig
  - AXY-31:创建/删除词汇恢复;缺发布状态行视为未发布(语义反转,默认不可见);发布前置经发布闸门校验模型绑定(BR-4)
  - 校验文件勿复写框架界限字面值,一律引用常量
- 未决项:发布端点构造 `apiAdminAgentPublish`(`src/config/routes.ts`)存在,但 `requests.ts` 未封装对应请求函数,待核对;`ADMIN_AGENT_TEMPLATE_MAX=20000` 注释标注「技术默认,建议,待确认」
