# tool 业务规则

AI 会话进入本域开发前必读;全局纪律见根 AGENTS.md。

- 端点与 wire 契约:单一真源为 `src/feature/tool/validation.ts`;端点清单(实现于 `src/feature/tool/requests.ts`):
  - GET `/api/admin/tools` —— 列全量工具清单
  - POST `/api/admin/tools` —— 创建 mcp 工具(内部工具不提供新增,category 固定 mcp;默认禁用),回工具视图
  - PATCH `/api/admin/tools/:toolId` —— 更新元数据,key 与分类不可改
  - POST `/api/admin/tools/:toolId/state` —— 启用/禁用;禁用即物理踢出,须携带 `confirmKick` 否则拒绝(TOOL_KICK_REQUIRED)
  - GET `/api/admin/tools/:toolId/affected-agents` —— 禁用前反查受影响 agent 清单(确认弹窗载荷)
  - GET/PUT `/api/admin/agents/:agentId/tools` —— 读/整组替换 agent 工具集(PUT 写入时 DB 层原子校验启用门控,未启用工具被拒 TOOL_DISABLED)
  - GET `/api/internal/tool-assembly` —— python extra_agent_tools 工厂反查装配清单(internal 持注册表 key;mcp 持连接配置与凭据引用,密钥由 python 就地解析不经本端点)
  - 界限:`TOOL_NAME_MAX=100`、`TOOL_DESCRIPTION_MAX=2000`;分类 `internal | mcp`;连接配置判别联合 `transport: streamable_http`(url+headers)| `stdio`(command+args+env)
- 数据表:`tool`、`agent_tool_binding`;表结构属主 `src/feature/tool/infrastructure/db/tool-schema.ts`(MCP 鉴权密钥不入本库,落框架凭据存储,`credentialId` 只持引用;`tool_key_unique` 为 key 非空部分唯一索引;绑定外键 onDelete restrict,本期无删除工具)
- 错误码:无独立错误码文件;工具相关域码登记于 `src/share/ai/error.ts`:`AI_TOOL_MISSING`(404)、`AI_TOOL_DISABLED`(409)、`AI_TOOL_KICK_REQUIRED`(409);公共码同 admin
- 本域特有纪律与技术债:
  - ADR-0029 AgentScope:Toolkit 注册工具(含 MCP);工具装配清单是 python 反查内部读端点
  - ADR-0034:python 无持久层,工具元数据真源在 Next 库
  - 禁用即物理踢出(同事务删 agent_tool_binding);确认弹窗 `confirmKick` 是服务端防线非仅前端
  - 敏感 header/env 值应入凭据 payload,契约只约束形状不做密钥识别
- 未决项:未发现
