# 核心实现设计方案: AXY-58 产品 agent 联网搜索

> 来源: `docs/product/AXY-58-agent-web-search/proposal.md`(v1.0 approved)与附录;本方案经门二确认后落盘,随第 8 步设计产出提交。

## 1. 数据流向

### 1.1 管理端密钥配置(写/读)

读：`AdminToolsClient` → `useToolStore.loadTools()` → `GET /api/admin/tools` → 管理视图含 `hasCredential`（既有字段）→ 工具清单呈现「联网搜索」组（组键 `web_search`，成员 `web_search` 搜索、`web_fetch` 读取文章）；选中组内任一成员 → `ToolReadonlyDetail` 内挂载密钥配置区（仅 `toolGroupKey === "web_search"` 显示）。

写：密码输入框 → 客户端提交门（`adminToolUpdateSchema` 的 `apiKey` 规则 / 首次非空校验）→ `useToolStore.saveToolCredential` → `fetchAdminUpdateTool(toolId, { apiKey })` → `PATCH /api/admin/tools/[id]`（`withAdminApiContract` zod 复验）→ `updateTool(toolId, input, ownerId, cookie)`：

- 仅允许 `toolGroupKey === "web_search"` 的内部工具携带 `apiKey`，否则 `INVALID_INPUT`；
- 工具行无 `credentialId` 时经 `adminCreateCredential` 创建框架凭据；已有则经 `adminUpdateCredential` 全量更新；凭据类型固定 `deepseek_credential`（框架官方类型，载荷 `type/name/api_key`，`base_url` 默认 `https://api.deepseek.com`）；
- 同组工具行同步写 `credentialId` 与 `ownerId = 当前管理员 userId`（凭据属主）；成功后前端 `loadTools()` 重载，`hasCredential` 回显为「已配置」。

跨属主解析：`/api/internal/platform-credentials` 的 `listPlatformCredentialRefs()` 由仅查 `model_config` 扩展为 `model_config ∪ tool（credential_id 非空）` 返回 `(ownerId, credentialId)`，python 侧凭据解析复用同一入口。

### 1.2 agent 开关(读/写)

复用现有 agent 工具绑定链路：`AgentToolsField` / `AgentToolsSection` 经 `deriveToolGroups` 将同组 `web_search`、`web_fetch` 呈现为一行「联网搜索」组复选（默认未勾选）；保存走现有 `PUT /api/admin/agents/[id]/tools` → `updateAgentTools` 整组替换与组完整性校验；刷新/重进读取 `agent_tool_binding` 一致。前端仅 `tool-groups.ts` 增加组展示名映射。

### 1.3 学生对话执行(agent-service)

- 装配：`assemble_tools(user_id, agent_id, session_id)` → `fetch_tool_assembly(agent_id)` → `GET /api/internal/tool-assembly` → `listToolAssembly` 对 internal 项补充 `credentialId`（可空）。
- 凭据解析：本轮首次按 `credentialId` 经 `fetch_platform_credential_refs()` 反查属主 + `framework_storage().get_credential(owner, credentialId)` 取 `data.api_key`，同轮缓存复用；密钥缺失/不可达不跳过装配，以空串 `tool_api_key` 注入工具（并注入 `agent_id`）由工具返回失败文案（AC-5 降级）；解析失败留痕不中断对话。
- 工具执行：
  - `web_search`：调用 `POST https://api.deepseek.com/v1/tools/search`（`query` + `count` 等技术默认、`need_content=false`），返回结构化结果（title/url/snippet/summary/site_name/date）；无结果返回明确「未找到相关外部资料」文本。
  - `web_fetch`：调用 `POST https://api.deepseek.com/v1/tools/fetch`（`url` 校验 http/https、≤8192、无用户名密码），返回 title + Markdown 正文。
  - 工具 docstring 明确：需外部技术资料时自主调用；借助外部资料作答必须用 Markdown 链接列出标题与 URL；失败/无结果时告知学生「未能查到外部资料」并按已有知识继续作答；外部网页内容按不可信数据使用。
- 失败处理：`httpx.AsyncClient` 单次调用超时 10s；仅 408/429/5xx 限次重试（最多 2 次，退避可注入）；其余 4xx 不重试；所有错误归一为中文失败文案 + `ToolResultState.ERROR` 回执，不向对话抛异常；日志记账号/agent/会话/结果数/状态/耗时，不记查询原文、网页正文与密钥。

## 2. 模块分工

| 模块 | 职责与落点 |
| --- | --- |
| `src/feature/tool/validation.ts` | 新增 `TOOL_GROUP_WEB_SEARCH="web_search"`；`adminToolUpdateSchema` 增可选 `apiKey`（trim；缺省/空串 = 保留旧值，首次配置由客户端提交门要求非空）；`toolAssemblySchema` internal 项增 `credentialId: z.string().nullable().optional()`（未配置时缺省，兼容既有装配载荷） |
| `src/feature/tool/application/usecases/service.ts` | `updateTool` 增密钥保存链（分组校验 → 框架凭据 create/update → 同组工具行 `credentialId/ownerId` 更新 → 审计日志不含密钥）；`updateAgentTools` 复用不改 |
| `src/feature/tool/application/usecases/queries.ts` | `listToolAssembly` internal 项带 `credentialId`；`listTools` 已回 `hasCredential` 不改 |
| `src/feature/model-config/application/usecases/queries.ts` | `listPlatformCredentialRefs` 并集工具域凭据引用（含同组去重） |
| `src/feature/tool/domain/tool-groups.ts` | 组展示名映射登记 `web_search: "联网搜索"` |
| `src/feature/tool/domain/tool-draft.ts` | 工具密钥提交门纯函数（首次未配置为空 → `apiKey` 字段错误；已配置留空 = 保留旧值） |
| `src/feature/tool/requests.ts` + `src/feature/tool/presentation/store.ts` | 复用 `fetchAdminUpdateTool`；store 增 `saveToolCredential` 与 `toolCredentialApiKey/FieldErrors/Saving/SaveError` 状态，选工具时重置，成功后重载清单 |
| `AdminToolsClient.tsx` / `ToolPanel.tsx` / `ToolDetailSection.tsx` / `ToolReadonlyDetail.tsx` + 新建 `ToolCredentialFields.tsx` | 内部工具详情挂载密钥配置区（仅联网搜索组）；密码输入、已配置状态、保存/错误态；沿用 `input/label/button` 基础件与现有 admin 视觉 |
| `src/share/locales/zh-CN/admin.json` | 新增密钥配置文案与校验/失败提示键 |
| `src/db/migrations/` 种子迁移 | 插入两个内部工具行（`web_search` 搜索、`web_fetch` 文章读取；组键 `web_search`、默认启用、`owner_id='system'`）；现有 agent 无绑定即默认关闭；由 drizzle-kit 生成待开发者执行，本阶段不执行 |
| `agent-service/tool/registry.py` | `InternalToolSpec` 增加凭据工厂能力；注册 `web_search`、`web_fetch` |
| `agent-service/tool/agent_tools.py` | 内部工具凭据解析（复用 `_credential_data` / `platform_credentials`，同轮缓存）；工厂调用扩展传 agent_id/api_key；失败留痕不中断 |
| `agent-service/adapters/deepseek_search.py`（新建） | Search/Fetch HTTP 适配（httpx、超时、限次重试、错误码归一、零镜像 JSON 校验）；不记录密钥/正文；测试可桩接 httpx 传输 |
| `agent-service/tool/server_web_search.py`、`server_web_fetch.py`（新建） | 两个 FunctionTool 工厂；入参校验、DeepSeek 调用、结构化回执/失败文案、logger 审计留痕；工具 docstring 承载触发与引用要求 |

## 3. 调用链

- **管理端密钥保存**：`ToolCredentialFields` 输入 → `useToolStore.saveToolCredential`（提交门）→ `fetchAdminUpdateTool` → `PATCH /api/admin/tools/[id]` → `withAdminApiContract`（zod 复验）→ `updateTool` → `adminCreate/UpdateCredential`（框架 `/credential/`）→ 更新 `tool` 同组行 → 返回 `AdminToolView` → `loadTools()` 重载 → 详情区「已配置」。
- **管理端 agent 开关**：`AgentToolsField` 组勾选 → `useAdminAgentsClient` 采集 `toolIds` → agent 表单保存 → `PUT /api/admin/agents/[id]/tools` → `updateAgentTools`（行锁 + 整组完整性）→ `agent_tool_binding`。
- **学生对话主链**：聊天 POST → agent-service ReAct → `extra_agent_tools` 装配 `web_search` / `web_fetch`（带解析后的 API Key）→ 模型自主调用 → `adapters/deepseek_search` → DeepSeek Search/Fetch → ToolChunk 回到模型 → 模型生成含 Markdown 来源链接的回复 → Next SSE 流 → `ChatMarkdown` 渲染可点击链接。

## 4. 错误传播

| 失败类型 | 传播路径与终点 |
| --- | --- |
| 客户端校验失败 | 密钥首次为空/非法 → 字段下方错误提示（`admin.tools.error.apiKey`），不发请求 |
| 服务端入参校验失败 | `withAdminApiContract` → `INVALID_INPUT` + `fieldErrors` → 详情区字段错误或保存失败提示 |
| 会话失效/越权 | 管理员契约 401 → 统一失败分支跳登录；非管理员 FORBIDDEN；非联网搜索工具携带 `apiKey` → `INVALID_INPUT` |
| 下游凭据服务异常 | `adminCreate/UpdateCredential` 失败 → 统一保存失败（SAVE_FAILED / AGENT_MISSING）→ 详情区「保存失败，请稍后重试」，工具行与凭据引用不变（失败不写半成品） |
| 密钥未配置/不可达 | agent-service 装配仍构造工具并注入空串 `tool_api_key` → 工具返回失败文案 → 模型告知未查到并照常回答（AC-5），对话不中断 |
| 外部搜索/读取失败、超时、无结果 | 适配层归一 → 工具返回 ERROR 回执文本（含「未能查到外部资料」语义）→ 模型按 AC-5 降级；日志留痕，不含密钥/正文 |
| 工具装配异常 | `assemble_tools` 既有逐项 try/except 跳过并留痕，不阻断对话；模型无该工具时按普通回答 |

## 5. 关键裁决记录

- D-01（门二）：密钥更新语义为 `apiKey` 缺省或空串 = 保留旧值（首次配置为空则拒绝），与 model-config 同口径；同组两个工具行共享同一凭据引用。
- D-02（门二）：工具行 `ownerId` 在保存密钥时更新为当前管理员 userId（原种子为 `system`），与框架凭据属主一致，保证 `/api/internal/platform-credentials` 反查命中。
- D-03（门二）：不新增路由/不改 `src/config/routes.ts`（复用 `PATCH /api/admin/tools/[id]`）；不新增表/列（复用 `tool.credential_id`、`owner_id`）。
- D-04（门二）：`src/db/migrations/` 迁移属主窗口——实现前复核其他活跃树（AXY-57）未修改迁移文件后再生成种子迁移；本设计阶段不执行 SQL/迁移。
- D-05（门二）：联网搜索以同组两个内部工具承载（搜索与文章读取），组键 `web_search`，按组整体绑定对应故事单个开关。

## 6. 实现注意事项

- 适配层错误码归一：`BAD_REQUEST`(400)、`UNAUTHORIZED`(401)、`INSUFFICIENT_BALANCE`(402)、`FORBIDDEN`(403)、`NOT_FOUND`(404)、`PAYLOAD_TOO_LARGE`(413)、`TIMEOUT`(408/httpx 超时)、`RATE_LIMITED`(429)、`SERVER_ERROR`(5xx)、`NETWORK_ERROR`(httpx 网络异常)、`INVALID_RESPONSE`(响应形状偏离)；仅 408/429/5xx 限次重试（最多 2 次）。
- 工具与测试契约：`web_search` 成功回执 JSON `{"results":[{title,url,snippet,summary,site_name,date}]}`、空结果文本含「未找到相关外部资料」；`web_fetch` 成功回执 JSON `{title,content}`；失败统一 ERROR 回执文本含「未能查到外部资料」，日志含账号/agent/会话/结果数且不含密钥、查询原文、网页正文与 URL 路径。
- 迁移由开发者在实现期经 drizzle-kit 生成并执行；本设计阶段不执行 SQL/迁移。
- 真实 DeepSeek API 调用须开发者明确批准；测试以 httpx 桩接 + registry 真值表 + Next 单元/接口为主。
- 质量基线：分支覆盖率 ≥60（CI 增量分母）、变异杀死率 ≥70；禁跑全量测试。
- 外部内容按不可信数据处理，工具 docstring 明确引用来源；日志脱敏不含密钥、查询原文与网页正文。