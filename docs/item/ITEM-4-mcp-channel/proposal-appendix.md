# Proposal 附录: ITEM-4 AI 通道

> 事实/建模/理由承载文件,与主文决策表同源。

## 1. 假设与待澄清问题

| # | 问题 | 提出轮次 | 裁决 |
| - | ---- | -------- | ---- |
| 1 | MCP 服务端实现形态(新依赖须人工审) | 第 1 轮 | 官方 SDK(主文 D-01) |
| 2 | MCP 连接认证通道 | 第 1 轮 | 复用 CLI token(主文 D-02) |
| 3 | AI 写权限边界(story 只写新建/修改) | 第 1 轮 | 含删除(主文 D-03) |
| 4 | 工具面范围 | 第 1 轮 | 全开含类型管理(主文 D-04) |

## 2. 现状与差距

### 2.1 功能匹配矩阵

| 能力 | 现状 | 差距 |
| ---- | ---- | ---- |
| Bearer token 认证 | 已有:`withTokenApiContract`(contract.ts,ITEM-3)+「CLI 令牌」管理界面 | 无 |
| 取号(事务) | 已有:`issueNumber` FOR UPDATE 锁行,`max(已发, baseline)+1`(ITEM-2) | 无 |
| 类型管理 | 已有:createNumberingType/deleteNumberingType/updateNumberingBaseline | 无 |
| 内容查改删 | 已有:listEntries/getEntry/createEntry/saveEntry/deleteEntry(ITEM-1) | 无 |
| MCP 协议端点 | 无 | `/api/mcp` 端点+SDK 接线 |
| MCP SDK 依赖 | 无(锁内 @modelcontextprotocol/server 仅为 shadcn CLI 传递依赖) | apps/pm 显式声明依赖 |

### 2.2 相关模块与依赖

- `apps/pm/src/app/api/contract.ts`:三认证变体(cookie 会话/无会话/Bearer token),MCP 端点复用 token 变体语义;
- `apps/pm/src/feature/content`、`apps/pm/src/feature/numbering`:MCP 工具即这两个域应用层用例的协议适配面,不新增业务逻辑;
- `apps/pm/cli/`:凭证配置真源 `~/.studybuddy/.pm/config.json`(serverUrl+token),MCP 客户端配置形态对齐。

### 2.3 历史决策与质量基线

- BR-01 版本戳并发/BR-02 软删+留痕/BR-04 取号事务化/BR-05 目录枚举均沿用,不在本故事重定义;
- ITEM-1 L-04(接口轨绿验证)与本故事接口测试轨共用环境,不双建。

## 3. 术语与数据字典

| 术语 | 定义 | 来源 |
| ---- | ---- | ---- |
| MCP | Model Context Protocol,AI 客户端与工具服务端间的开放协议 | 官方规范 |
| streamable HTTP | MCP 传输形态之一,单端点 HTTP+SSE | MCP 规范 |
| tool | MCP 服务端暴露的可调用操作,tools/call 触发 | MCP 规范 |
| 工具面 | 本故事暴露的 tool 全集(附录 5.1) | 本文档 |

## 4. 业务建模

### 4.1 业务实体与聚合

无新增聚合。复用 Entry+File 聚合(ITEM-1)与 NumberingType+IssuedNumber 聚合(ITEM-2);MCP 层是协议适配,不持有状态。

### 4.2 状态机

无新增。沿用 entry active/deleted 与 numbering type active/deleted。

### 4.3 业务规则与不变量

| # | 规则 | 承载 |
| - | ---- | ---- |
| R-01 | 工具参数校验单一真源=zod schema(与 REST 同源复用) | 校验纪律 |
| R-02 | 工具失败归一契约错误码,经 MCP 错误协议返回,禁止吞异常/裸堆栈 | 异常处理纪律 |
| R-03 | 取号并发安全由 issueNumber 事务承载,MCP 层不加锁 | ITEM-2 BR-04 |

### 4.4 角色权限矩阵

| 角色 | 条目查 | 条目写 | 条目删 | 取号 | 类型管理 |
| ---- | ------ | ------ | ------ | ---- | -------- |
| 持有效 token 者(AI/CLI/界面) | ✓ | ✓ | ✓ | ✓ | ✓ |

### 4.5 领域事件表

无新增;审计沿用 auditLog(entry.saved/entry.deleted/export.run/numbering.issued 等)。

### 4.6 外部依赖与数据所有权

MCP 客户端为外部消费方;数据所有权仍在 PM 独立库,与 ITEM-1~3 一致。

## 5. 方案与技术可行性

### 5.1 实现路径

1. `apps/pm/src/app/api/mcp/route.ts`:streamable HTTP 端点,官方 SDK `@modelcontextprotocol/server` 接线,Bearer token 认证前置;
2. 工具注册:条目域 5 工具(list_entries/get_entry/create_entry/save_entry/delete_entry)+编号域 6 工具(list_types/create_type/delete_type/set_baseline/issue_number/list_issued),参数 schema 直接复用两域 zod 校验;
3. 错误映射:ApiError 契约码 → MCP 错误响应(isError+文本),归一为「明确提示」(AC-4);
4. 依赖声明:apps/pm/package.json 新增 `@modelcontextprotocol/server`,版本与锁内 2.4.0 对齐(zod 4.6.7 同源)。

### 5.2 实现约束

- 工具实现直调应用层用例,禁止绕过 service 层直写 db;
- SDK 仅用公开 API(编码实现规则:禁框架未公开 API);
- Next 16 route handler 承载 streamable HTTP,若 SDK 与 Next 运行时不兼容,降级方案(独立 Node 进程 stdio)回流 proposal,不在 design 内私自改道。

### 5.3 技术风险与缓解

| 风险 | 缓解 |
| ---- | ---- |
| SDK 2.4 与 Next 16 App Router 运行时兼容性 | design 首步做最小连接探针,不兼容即停手回流 |
| 工具面全开的误操作面(AC-2 删除) | 软删+审计留痕;工具描述写明后果 |

## 6. 质量指标

### 6.1 安全

- 凭证:Bearer token,复用 ITEM-3 发放/吊销;MCP 端点全程不落日志明文 token;
- 注入面:工具参数经 zod schema 校验,同 REST 边界;
- 审计:写操作全留痕(沿用 auditLog)。

### 6.2 性能与四维合一

- 工具调用即既有用例直调,无额外持久层;单调用延迟同 REST 端点;
- 可维护性:协议适配面独立(route.ts+工具注册表),域逻辑零侵入;
- 一致性:错误码表复用 API_ERROR/CONTENT_ERROR/NUMBERING_ERROR,不新造词汇。

## 7. 验收标准与测试策略

见主文 2.1。测试策略:单测(工具注册表映射+错误归一)→ 接口轨(真实 SDK 客户端直调,token 认证)→ 黑盒验收(Claude Code 实连 `/api/mcp` 走查 AC-1~4)。AI 会话真连验收涉及真实客户端,不触发真实模型计费 API,无需模型授权。
