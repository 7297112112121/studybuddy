# model-config 业务规则

AI 会话进入本域开发前必读;全局纪律见根 AGENTS.md。

- 端点与 wire 契约:单一真源为 `src/feature/model-config/validation.ts`;端点清单与界限要点:
  - GET `/api/admin/model-configs` —— 列平台模型配置(不含密钥),载荷 `modelConfigViewsSchema`
  - POST `/api/admin/model-configs` —— 创建,`modelConfigCreateSchema`:name/model/apiKey 必填,baseUrl 可选
  - PATCH `/api/admin/model-configs/[id]` —— 更新,`modelConfigUpdateSchema` 全字段可选;apiKey 缺省或空串=保留旧值(服务层组装框架凭据全量 payload 时补旧密钥)
  - DELETE `/api/admin/model-configs/[id]` —— 被 agent 绑定时服务端阻止(业务裁决:阻止删除),折算 AI 域占用码,成功无载荷
  - GET `/api/admin/credential-types` —— 官方凭据类型注册表(类型判别值+展示名),`credentialTypeItemsSchema`,表单下拉源
  - 界限常量:MODEL_CONFIG_NAME_MAX=100、MODEL_CONFIG_MODEL_MAX=200、MODEL_CONFIG_BASE_URL_MAX=2000;providerType 值域为框架凭据类型官方注册表(11 种),服务层动态校验,wire 层仅非空约束
  - 管理视图 `modelConfigViewSchema`:密钥永不透出(api_key 只存框架凭据存储),credentialId 为框架凭据资源 id(非密);内部读端点 GET `/api/internal/platform-credentials` 载荷 `platformCredentialRefsSchema`(ownerId+credentialId,python 跨属主策略消费)
- 数据表:model_config、agent_model_binding;表结构属主 `src/feature/model-config/infrastructure/db/model-config-schema.ts`(name 唯一=业务裁决禁止模型同名;绑定 1:1 且必绑才能保存;删除时绑定行经外键 restrict 阻止;baseUrl 为凭据 payload 副本供回显)
- 错误码:无独立错误码文件;AI_MODEL_CONFIG_IN_USE(删除被绑定配置,HTTP 409)登记于 `src/share/ai/error.ts`
- 本域特有纪律与技术债:
  - ADR-0029 硬约束「模型接入一律经 Credential 配置切换,禁止代码硬编码提供方」
  - ADR-0034 AI 服务持久化边界(python 无持久层,持久化归 Next)
  - ADR-0033 读写经统一 HTTP 接口
- 未决项:schema 文件头注与 validation.ts 职责表述不一致(头注写「入参契约在 admin 域 request.ts」,validation.ts 自称单一真源),待核对是否待更新;providerType 注册表数量「11 种」仅见于 schema 注释,与 GET credential-types 动态返回的一致性待核对
