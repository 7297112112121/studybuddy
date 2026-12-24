# agent-publish 业务规则

AI 会话进入本域开发前必读;全局纪律见根 AGENTS.md。

- 端点与 wire 契约:单一真源为 `src/feature/agent-publish/validation.ts`;端点清单与界限要点:
  - PUT `/api/admin/agents/[agentId]/publish` —— 设置指定平台 agent 发布状态;入参 `adminAgentPublishSchema` 仅含布尔 published;幂等无效果,写端点成功无载荷;管理端弹窗确认后的唯一转换通道;动态段构造单点 `apiAdminAgentPublish`(`src/config/routes.ts`)
- 数据表:agent_publish_state;表结构属主 `src/feature/agent-publish/infrastructure/db/agent-publish-schema.ts`(发布可见性唯一真源;以框架 agent id 为键、不设外键(agent 本体在 python 框架存储);published 默认 false;新建 agent 时显式插入未发布行)
- 错误码:无独立错误码文件
- 本域特有纪律与技术债:
  - 缺行一律视为未发布(AXY-31 语义反转、默认不可见)
  - 本域无专属 ADR 命中;ADR-0033 读写经统一 HTTP 接口(通用纪律)
- 未决项:未发现
