---
title: "Proposal 附录: AXY-58 产品 agent 联网搜索"
description: "假设、现状差距、建模、可行性与质量属性的展开"
version: 0.1
status: pending_review
related:
  - ./proposal
normative_language: zh-CN
---

# Proposal 附录: AXY-58 产品 agent 联网搜索

> 理由附录：承载事实、建模与展开，与主文同版本演进。story.md 为唯一故事真源，故事复述与 AC 原文引用不复制。按节号 / D-xx 编号取用。

## 1. 假设与待澄清问题

| # | 内容 | 状态 |
| - | ---- | ---- |
| A-1（假设） | 联网搜索开关复用 AXY-31 既有 agent 工具绑定与工具管理入口，按 agent 默认未绑定；不新增独立配置字段 | 可纠正默认 |
| A-2（假设） | 工具密钥按 D-06 在工具配置处录入并写入框架凭据存储（与 model-config 凭据同源），工具行仅存凭据引用，明文不回显 | 待设计核对 |
| A-3（假设） | 密钥未配置或无效时允许管理员开启 agent 开关，学生对话时按失败降级（AC-5），不阻断开关保存 | 可纠正默认 |
| A-4（假设） | 检索查询、结果与文章正文不持久化；审计日志仅记元数据，不含查询原文与正文 | 可纠正默认 |
| A-5（假设） | 搜索触发由 agent 自主判断；工具说明要求模型在借助外部资料作答时以 Markdown 链接列出标题与 URL（现有 Markdown 渲染已支持链接） | 可纠正默认 |
| A-6（假设） | 依赖 AXY-31 于 2026-12-11 收束且早于 ai-state 事件流上线，无 exited 记录；提出者 2026-12-20 裁定认可为已收束能力 | 已确认（2026-12-20） |
| C-1（待澄清） | 依赖 AXY-31 事件流无记录导致 ready 阻塞——已决：提出者认可已收束，继续 AXY-58 | 已决（2026-12-20） |
| C-2（待澄清） | DeepSeek 接入形态——已决：独立 Search/Fetch API（D-02） | 已决（2026-12-20） |
| C-3（待澄清） | 密钥来源——已决：工具配置处添加密钥配置（D-06） | 已决（2026-12-20） |

## 2. 现状与差距

### 2.1 功能匹配矩阵

| # | story 中的能力 | 现状 | 证据(模块/文件/文档) | 差距说明 |
| - | -------------- | ---- | ---------------------- | -------- |
| 1 | 管理面板按 agent 开关联网搜索并保存 | 部分实现（已有工具域按 agent 绑定入口，无联网搜索工具） | `src/feature/tool/infrastructure/db/tool-schema.ts`（tool、agent_tool_binding）；`src/feature/tool/application/usecases/queries.ts`（tool-assembly 读端点）；`src/feature/admin/presentation/components/AgentToolsSection.tsx`；AXY-31 管理面板 | 无联网搜索内部工具行与实现；无「联网搜索开关」 |
| 2 | 开启后自动搜索技术教程并读取文章正文作答 | 未实现 | `agent-service/tool/registry.py`（内部工具仅 calendar/plan/classroom/quiz）；全仓无 DeepSeek 搜索接入与联网调用 | 无 DeepSeek Search/Fetch 适配、无内部工具、无凭据解析 |
| 3 | 关闭态不联网搜索或读取文章 | 未实现（能力缺失） | 同上；当前 agent 无外部搜索能力 | 开关关闭时须保证不装配工具、零外部调用 |
| 4 | 回复中列出可点击来源链接 | 部分实现（Markdown 链接渲染已有，无来源生成） | `src/feature/chat/presentation/components/ChatMarkdown.tsx`；ADR-0039/ADR-0049（remark-gfm）；故事 AXY-54 | 无搜索来源 URL 生成与引用约定 |
| 5 | 搜索失败/无结果时明确告知并照常作答 | 未实现（无外部调用链路） | `agent-service/tool/agent_tools.py`（装配失败跳过留痕）；`agent-service/tool/server_*.py`（现有内部工具错误处理先例）；AXY-25 AC-6（回复失败重试入口） | 无外部失败到学生可见文案的降级规则 |
| 6 | 工具密钥在工具配置处配置（实现支撑） | 部分实现（框架凭据存储与 model-config 凭据链路已有；tool 表有 credentialId 列，工具凭据链延后） | `src/feature/model-config/application/usecases/service.ts`；`src/share/ai/agent-client.ts`（`/credential/` 接口）；`src/feature/tool/infrastructure/db/tool-schema.ts`；`src/feature/tool/application/usecases/service.ts`（「凭据链延后」注） | 内部工具无密钥录入入口与解析链 |

### 2.2 相关模块与依赖

- **工具域**：`tool`（内部/MCP 工具目录、启用门控、`credentialId`）、`agent_tool_binding`（agent→工具绑定）、`/api/internal/tool-assembly` 读端点、内部工具两段式上线（代码注册表 + 迁移种子）。
- **管理面板**：`AgentToolsSection.tsx` / `AgentToolsField.tsx`（按 agent 勾选工具）、`AdminToolsClient.tsx` / `ToolDetailSection.tsx` / `ToolReadonlyDetail.tsx`（工具管理详情）、AXY-31 管理面板 agent 配置入口。
- **模型配置与凭据**：`src/feature/model-config/`（凭据创建/更新经 `agentClient` 调框架 `/credential/`）、`src/share/ai/agent-client.ts`、框架凭据存储（`agent-service/framework_storage.py`）。
- **agent-service**：`app.py`（`extra_agent_tools=assemble_tools`）、`tool/agent_tools.py`（按装配清单构造 `ToolBase`）、`tool/registry.py`（内部工具注册表）、`tool/server_*.py`（内部工具实现先例）、`adapters/next_client.py`（内网 HTTP 统一出口）、`adapters/platform_credentials.py`。
- **聊天与渲染**：`src/feature/chat/`（SSE 流、消息文本部件）、`ChatMarkdown.tsx`（react-markdown + remark-gfm，可渲染链接）、ADR-0039/0049。
- **外部提供方**：DeepSeek 官方独立 Search/Fetch API（`/v1/tools/search`、`/v1/tools/fetch`，Bearer 鉴权）。

### 2.3 历史决策与质量基线

- **相关 ADR**：ADR-0029（AgentScope 2.0；模型接入经 Credential 配置；用户隔离）；ADR-0034（AI 持久化边界：python 无持久层）；ADR-0035（pino JSON 行日志）；ADR-0038（agent-service HTTP 统一经 httpx.AsyncClient，凭据调用方注入）；ADR-0039/ADR-0049（react-markdown + remark-gfm 渲染链接）；ADR-0040（pytest + pytest-asyncio）；ADR-0045（ai-state 事件流，AXY-31 早于其上线）。
- **外部文档事实（DeepSeek 官方文档，2026-12-20 查阅）**：独立 `POST /v1/tools/search`（query 必填，count 1–50 默认 10，need_content 可选返回正文，结果含 title/url/snippet/summary/content/site_name/date/authority）与 `POST /v1/tools/fetch`（url 为 http/https、≤8192、不得携带用户名密码；返回 title 与 Markdown 正文）；Bearer API Key 鉴权；Search/Fetch 按成功请求计费（各每千次 5 元）；408/429/5xx 可等待后重试，402 需充值、其它 4xx 不应重试；Search 暂不支持图片搜索。服务端联网工具（`deepseek_web_search`/`deepseek_read_url`）仅 deepseek-flash/Responses `web_search` 仅 deepseek-v4-pro，需绑定 DeepSeek 模型。
- **既有故事/提案**：AXY-31（管理面板 agent 配置与工具绑定）；AXY-25（聊天对话与失败重试入口）；AXY-54（聊天 Markdown 渲染/GFM 链接）。
- **历史质量基线**：分支覆盖率 ≥60、变异杀死率 ≥70（变更 src 文件增量口径，ADR-0036/0037 与单元测试纪律）；接口测试真依赖直连 PG/Redis，禁桩接；E2E 对生产构建产物跑，LLM 调用 mock/回放；非开发者明确批准禁止真实模型 API 测试（AGENTS.md 测试规则）；python 侧唯一测试框架 pytest（ADR-0040）；测试输出窄过滤。
- **历史事故与技术债**：工具域「凭据链延后（合并约定未定，credentialId 列保留）」为显式技术债；工具组词汇当前仅 `calendar_crud`；全仓无 DeepSeek 搜索/凭据配置；无直接相关历史事故。
- **检索范围**：`docs/dev/adr/index.md`、`docs/product/AXY-31-agent-centralized-management/`、`docs/product/AXY-25-chat-companion/`、`docs/product/AXY-54-chat-markdown-render/`、`src/feature/tool`、`src/feature/admin`、`src/feature/model-config`、`src/feature/chat`、`agent-service/` 源码、`.agents/rules/` 测试纪律、DeepSeek 官方文档。

## 3. 术语与数据字典

| 项 | 所属 | 含义/类型 | 约束 | 隐私级别 | 保留策略 |
| -- | ---- | --------- | ---- | -------- | -------- |
| 联网搜索 | 能力 | 管理员按 agent 开启后，agent 检索外部网页并读取文章正文以辅助作答的能力 | 本期接入 DeepSeek 官方独立 Search/Fetch API | 公开 | — |
| 联网搜索开关 | agent 配置 | 布尔：开启/关闭 | 按 agent 唯一，默认关闭 | 内部 | 随 agent 配置（复用工具绑定） |
| 联网搜索工具 | 工具域 | 平台工具目录中的内部工具（搜索与文章读取） | 随后端发版种子插入，可按工具组整体绑定 | 内部 | 随工具目录 |
| 来源链接 | 对话回复 | 回复中指向技术教程/文章原文的可点击链接（Markdown） | 借助外部资料作答时必须给出 | 公开 | 随聊天消息沿用现有保留 |
| 联网搜索密钥 | 工具凭据 | DeepSeek API Key（密钥文本） | 仅工具配置处写入，存框架凭据存储；不明文落库、不回显、不入日志 | 敏感 | 保留至管理员更新/覆盖 |
| 检索查询 | 当轮调用 | 传给 DeepSeek Search 的查询文本 | 仅当轮内存，不持久化 | 敏感 | 不保留 |
| 文章正文 | 当轮调用 | Search 摘要/正文或 Fetch 返回的网页 Markdown | 仅当轮上下文，不持久化 | 敏感 | 不保留 |
| 工具凭据引用 | 工具域 | 工具行指向框架凭据存储的标识（credentialId） | 非密；随工具行保存 | 内部 | 随工具配置 |

## 4. 业务建模

### 4.1 业务实体与聚合

| 实体 | 聚合根 | 唯一标识 | 关键属性 | 归属聚合 |
| ---- | ------ | -------- | -------- | -------- |
| agent 联网搜索开关 | 是 | agent 标识 | 开启/关闭（默认关闭） | agent 配置聚合 |
| 联网搜索工具 | 是 | 工具业务键（内部工具 key） | 名称、启用状态、工具组键、凭据引用 | 工具聚合 |
| 联网搜索密钥 | 否 | 凭据标识（框架生成） | DeepSeek API Key（敏感，仅存凭据存储） | 工具聚合 |

- agent 联网搜索开关 – agent：1:1 / 开关归 agent 配置聚合 / 跨聚合引用 agent 标识。
- agent 联网搜索开关 – 联网搜索工具：N:1 / 绑定关系存 agent_tool_binding / 跨聚合仅存工具标识（组级整体绑定）。
- 联网搜索工具 – 联网搜索密钥：1:0..1 / 凭据归工具聚合但存框架凭据存储 / 跨存储仅持凭据引用（credentialId）。

### 4.2 状态机

**agent 联网搜索开关**

| 状态 | 含义 | 进入条件 | 允许的转换 | 触发事件 |
| ---- | ---- | -------- | ---------- | -------- |
| 关闭 | 该 agent 不装配联网搜索工具、不发起外部调用 | 新 agent 默认；管理员保存关闭 | 开启 | EV-01 |
| 开启 | 该 agent 在需要外部资料时自动搜索并读取文章 | 管理员保存开启 | 关闭 | EV-01 |

**联网搜索密钥**

| 状态 | 含义 | 进入条件 | 允许的转换 | 触发事件 |
| ---- | ---- | -------- | ---------- | -------- |
| 未配置 | 工具未关联可用密钥，调用按失败降级 | 工具初始化默认 | 已配置 | EV-04 |
| 已配置 | 框架凭据存储中存有可用密钥 | 管理员在工具配置处保存密钥 | 已配置（更新） | EV-04 |

#### 状态不变量与转换规则

- 不变量：开关为「关闭」时不得装配联网搜索工具或发起外部调用（引用 BR-01）；「未配置」或无效密钥不得被当作可调用密钥使用，按 BR-04/BR-05 降级；密钥明文不得被回显或写入日志（引用 BR-05/附录 6.1）。
- 非法转换：关闭 → 直接发起外部调用；未配置 → 直接成功调用。

### 4.3 业务规则与不变量

| 规则 | 校验时机 | 违反时 |
| ---- | -------- | ------ |
| BR-01 agent 联网搜索开关默认关闭；关闭态不得装配联网搜索工具、不得搜索或读取外部文章 | 入口校验（保存配置）/ 事件处理中（每轮装配与调用） | 拒绝外部调用，按原有方式作答 |
| BR-02 开启的 agent 遇到需要外部资料的技术问题时必须自动搜索技术教程并读取相关文章正文，无需学生显式触发 | 事件处理中（模型决策与工具调用） | 调用失败按 BR-04 降级 |
| BR-03 借助外部资料作答的回复必须列出可点击的来源链接，指向对应技术教程/文章原文页面 | 事件处理中（生成回复） | 视为缺陷修复；回复须补齐来源链接 |
| BR-04 搜索/读取失败、超时或无结果时必须明确告知学生未查到外部资料，并照常按已有知识继续作答，不得中断对话或报错 | 事件处理中（工具调用与回复生成） | 工具返回结构化失败并留痕，继续回复 |
| BR-05 联网搜索密钥必须由管理员在工具配置处配置并存入框架凭据存储；明文不得落库、回显或写入日志；密钥缺失或无效时按 BR-04 降级 | 入口校验（保存密钥）/ 事件处理中（调用前解析） | 拒绝保存非法输入；调用返回失败并留痕 |

### 4.4 角色权限矩阵

| 操作 | 管理员 | 学生 | 系统(agent-service) |
| ---- | ------ | ---- | ------------------- |
| 查看 agent 联网搜索开关配置 | 允许 | 拒绝 | 允许(只读) |
| 开启/关闭 agent 联网搜索开关 | 允许 | 拒绝 | 拒绝 |
| 配置/更新联网搜索密钥 | 允许(工具配置处) | 拒绝 | 允许(内部解析使用，不回显明文) |
| 对话中触发联网搜索与文章读取 | 拒绝 | 允许(仅本人会话且 agent 开启) | 允许(自动，按会话与开关) |
| 查看回复中的来源链接 | 拒绝 | 允许(仅本人会话回复) | 拒绝(仅透传回复文本) |

### 4.5 领域事件表

| 事件 | 载荷 | 生产者→消费者 | 幂等/重试 | 审计 |
| ---- | ---- | ------------- | --------- | ---- |
| EV-01 agent 联网搜索开关已保存 | agent 标识、开启/关闭 | 管理面板→agent-service 配置读取 | 以 agent 标识 last-wins | 是 |
| EV-02 联网搜索已执行 | 账号标识、agent 标识、会话标识、结果条数、结果状态(成功/空/失败)、耗时 | agent-service→仅审计 | 只读无幂等键；失败按限次重试 | 是（不含查询原文与网页正文） |
| EV-03 技术文章已读取 | 账号标识、agent 标识、目标 URL 与站点、结果状态、耗时 | agent-service→仅审计 | 只读无幂等键；失败按限次重试 | 是（不含网页正文） |
| EV-04 联网搜索密钥已配置 | 管理员标识、工具标识、凭据标识、操作(首次配置/更新) | 管理面板→工具域/凭据存储 | 以工具标识 last-wins（覆盖旧凭据） | 是（不含密钥明文） |

### 4.6 外部依赖与数据所有权

| 外部系统/模块 | 依赖内容 | 数据所有权 | 契约形式 |
| ------------- | -------- | ---------- | -------- |
| DeepSeek 官方 Search/Fetch API | 读取搜索结果与网页正文 | 外部网页数据归原站点/DeepSeek 提供方，本平台不写 | HTTP JSON API（Bearer 鉴权） |
| AgentScope 框架凭据存储 | 保存/解析管理员配置的 DeepSeek API Key | 凭据归框架凭据存储（管理员属主） | 框架 credential API |
| 工具域（tool / agent_tool_binding） | 工具元数据、凭据引用与 agent 绑定 | 工具配置与绑定归工具域 | 内网读端点 / 表 |
| AgentScope 2.0.12 工具接口 | 内部工具注册与运行期装配 | 工具实现归 agent-service | 框架 ToolBase / extra_agent_tools |
| 聊天渲染（react-markdown + remark-gfm） | 渲染回复中的来源链接 | 回复内容归聊天域 | 聊天消息文本部件 |

## 5. 方案与技术可行性

### 5.1 实现路径

- 选定在 agent-service 以内部工具注册联网搜索（搜索 + 读取文章），经既有 `extra_agent_tools` 装配链按 agent 下发；工具经 ADR-0038 既有 httpx.AsyncClient 统一出口调用 DeepSeek 官方独立 Search/Fetch API（D-02）。
- 密钥按 D-06 在管理端工具配置处录入，经既有框架凭据存储通道（model-config 同源 `/credential/` 接口）保存，工具行只持凭据引用；agent-service 沿用框架凭据解析先例读取。
- 管理端复用工具域与 AXY-31 agent 工具绑定入口，搜索与文章读取作为同一联网搜索工具组整体绑定（A-1）；无新增运行依赖包，不触发新 ADR 选型，提供方选择由 D-02 裁定。

### 5.2 实现约束(条件节)

- **数据迁移/初始化**：工具域两段式上线——内部工具注册表新增联网搜索工具（搜索与读取文章同组共享组键），Drizzle 迁移种子插入工具行（内部工具默认启用，现有 agent 无绑定即默认关闭）；不新增表或列，密钥复用 `tool.credentialId` 与框架凭据存储。
- **权限模型落地**：管理端沿用管理员鉴权（工具配置与 agent 绑定入口）；学生侧不新增工具配置入口；内网装配清单沿用服务令牌守卫并为内部工具补充凭据引用；密钥解析仅在服务端内部进行，不回传前端。
- **外部集成契约**：DeepSeek 独立 Search/Fetch API，base URL `https://api.deepseek.com`；`POST /v1/tools/search`（query、count 1–50、need_content 等）与 `POST /v1/tools/fetch`（url 为 http/https、≤8192、无用户名密码），Bearer 鉴权；按官方错误码映射结果（400/401/402/403/404/408/413/429/500/504），408/429/5xx 限次重试，其余 4xx 不重试；响应字段按官方 Schema 解析，无结果返回空列表。
- **可测试性钩子**：DeepSeek 调用封装为可替换适配层，pytest 桩接 HTTP 响应（不真实联网）；工具注册表真值表与工具装配测试；管理端工具/agent 配置组件与 store 测试；真实 DeepSeek API 联调须开发者明确批准。

### 5.3 技术风险与缓解

| 风险 ID | 风险 | 影响 | 缓解 |
| ------- | ---- | ---- | ---- |
| TR-01 | 模型可能遗漏来源链接，AC-4 不稳定 | 回复无出处，验收波动 | 工具结果固定含标题/URL，工具说明强制引用；验收抽测口径；设计评估回复兜底附来源 |
| TR-02 | DeepSeek 搜索/读取限流、超时或费用增长 | 回复等待、成本上升 | 单次调用超时上限、仅 408/429/5xx 限次重试；失败降级；日志观测耗时与失败率 |
| TR-03 | 目标站点拒绝抓取、正文缺失或内容质量低 | 回答依据不足 | 按官方错误码归一为空/失败，走 BR-04 降级；模型可换用搜索结果摘要 |
| TR-04 | 工具凭据链为既有技术债，补齐涉及工具域读写与框架凭据解析 | 实现面扩大、密钥配置失败 | 复用 model-config 凭据先例；接口/单元测试覆盖配置、回显与解析；密钥仅存凭据存储 |
| TR-05 | 外部网页内容含恶意指令或不可信内容 | 提示词注入、错误或越权行为 | 外部内容按不可信数据处理，验证见附录 6.1 |
| TR-06 | 与既有工具装配/绑定语义不一致（单个开关 vs 多工具） | 管理员看到多个勾选或部分绑定 | 用工具组语义整组绑定，对齐既有工具组校验与测试；设计阶段确认 |
| TR-07 | DeepSeek API 文档/字段/限额演进 | 接口失配 | 实现时按随包/官方当前文档核对并锁定字段解析；错误码归一测试 |

## 6. 质量指标

### 6.1 安全

| 项 | 基线 | 目标 | 验证方式 |
| -- | ---- | ---- | -------- |
| 注入防护 | 现有对话系统提示词与工具调用；无外部网页内容输入 | 搜索结果与文章正文按不可信数据处理，不执行其中指令、不改写系统指令、不产生越权工具调用；Fetch URL 仅接受合法 http/https（无用户名密码、长度上限） | 单元测试注入样例 + 代码走查 |
| 越权控制 | 管理员鉴权、服务令牌内网读端点、按 agent 绑定工具 | 开关与密钥配置仅管理员可读写；密钥明文永不回传前端；仅开启 agent 装配联网工具；未发布/未开启 agent 与跨账号会话不可调用外部工具 | 接口/单元负例（含库内回读） |
| 审计日志 | pino JSON 行日志；现有工具操作留痕 | 开关变更、密钥配置、每次搜索/读取记录账号/agent/会话/结果/耗时/失败码；不记录密钥明文、查询原文与网页正文 | 日志断言 + 代码走查 |

### 6.2 性能与四维合一

| 维度 | 项 | 基线 | 目标 | 验证方式 |
| ---- | -- | ---- | ---- | -------- |
| 性能 | 开启联网搜索的对话外部调用耗时 | 现状无外部搜索调用 | 单次外部调用超时上限、限次重试（仅 408/429/5xx），外部等待有上限且不无限阻塞回复 | 单元测试 + 运行日志时延观测 |
| 可靠性/可用性 | 外部搜索/读取异常与空结果 | 现有对话有失败重试入口（AXY-25 AC-6） | 失败/超时/空结果/密钥无效均按 BR-04 降级，对话不中断、界面不报错 | 单元测试异常分支 + 接口测试 |
| 兼容性 | agent 模型与现有工具/聊天链路 | AgentScope 2.0.12、Python 3.14、httpx、既有工具装配与 SSE；现有工具按各自开关装配 | 与 agent 绑定的模型无关；未开启 agent 行为不变；不改聊天 SSE 与 Markdown 渲染链路 | 既有测试回归 + CI |
| 可观测性 | agent-service 结构化日志 | pino JSON 域事件留痕 | EV-01~EV-04、失败码与耗时可追踪，脱敏 | 日志断言 + 代码走查 |
| 合规 | 无外部搜索数据落库 | 检索查询/结果/正文不持久化；密钥存框架凭据存储不明文落库/回显；向 DeepSeek 仅发送完成搜索所需查询与 URL | 安全评审 + 配置检查 + 代码走查 |

## 7. 决策理由展开(条件节)

- **D-02**：DeepSeek 官方联网能力有两条路径——(a) 独立 Search/Fetch API（`/v1/tools/search`、`/v1/tools/fetch`），按成功请求计费（各 5 元/千次），可封装为与模型无关的内部工具；(b) 服务端联网工具（deepseek-flash 的 `deepseek_web_search`/`deepseek_read_url`，Responses 的 `web_search` 仅 deepseek-v4-pro），只计 token 但要求 agent 绑定 DeepSeek 模型。故事要求任一按开关使用的 agent 都能联网，而模型由管理员任意绑定，故选 (a)；提出者 2026-12-20 确认。
- **D-03**：故事 AC-2/AC-4 要求自动搜索并读取正文、回复附来源链接；现有 ChatMarkdown 经 remark-gfm 已能渲染可点击链接，无需新增渲染能力；工具结果返回标题与 URL 即可满足来源展示。
- **D-06**：工具域已有 `tool.credentialId` 与框架凭据存储先例（model-config 经 agentClient `/credential/` 创建/更新管理员自有凭据）；提出者 2026-12-20 裁定密钥在工具配置处添加配置，故复用该通道而非环境变量或 agent 配置字段；该实现同时补齐工具域既有「凭据链延后」技术债。