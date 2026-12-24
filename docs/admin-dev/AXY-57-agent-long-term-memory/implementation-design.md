# AXY-57 产品 agent 长期记忆 核心实现设计方案

> 来源：proposal 1.0（approved）与门一/门二确认。档位 normal。

## 1. 数据流向

### 配置链（管理面板 → Next 业务库 → agent-service 读）

1. 管理员在管理面板「基础区」切换「长期记忆」→ 点现有「保存」→ `PATCH /api/admin/agents/[id]` 携带 `memoryEnabled` 布尔。
2. 路由完成既有框架更新与模型绑定 upsert 后，调 `setAgentMemoryEnabled` 幂等写 `agent_publish_state.memory_enabled`（缺行插入、有行更新，不触碰 `published`），pino 留痕 EV-01；预定义实例仍被 `isPresetInstance` 拦截（PRESET_IMMUTABLE）。
3. 管理面板 `GET /api/admin/agents` 合并 `memoryEnabled` 下发（缺行或预定义实例一律 false），刷新/重进回显持久值；PATCH 响应合并回传 `memoryEnabled` 使保存后界面不回跳。
4. agent-service 每轮装配经 `GET /api/internal/agent-memory?agentId=`（服务令牌）读开关，读取失败按关闭处理（fail closed，BR-08）。

### 记忆链（对话 → mem0 客户端 → 独立记忆库）

1. AgentScope 框架按 `(user_id, agent_id, session_id)` 每轮回调 `extra_agent_middlewares` 工厂。
2. 工厂读开关：关闭 → 仅返回既有 4 个域事件桥；开启 → 追加记忆中间件（内建 `Mem0Middleware` + 自研首轮固定注入中间件）。
3. 回复前：内建中间件按当前用户消息在 `user_id + agent_id` 作用域检索（top_k=5）并在 `ReplyStartEvent` 注入记忆提示；首轮中间件判距上次对话 ≥24h 时用同一 mem0 客户端 `get_all` 取最近 5 条追加注入一次，随后更新 `agent_memory_last_seen`。
4. 回复完成后：内建中间件同步 `add([user, assistant])`，mem0 用 DeepSeek 抽取 + 智谱 Embedding-3 向量化写入 pgvector 与本地 SQLite history。
5. 清除入口（预留）：agent-service `POST /internal/memory/purge`（服务令牌）按 `user_id` 执行 `delete_all` 并清空最近对话时间记录；注销流程上线后接入。

## 2. 模块分工

| 层 | 文件 | 职责 |
| - | ---- | ---- |
| Schema/迁移 | `src/feature/agent-publish/infrastructure/db/agent-publish-schema.ts` | `agent_publish_state` 加 `memory_enabled boolean not null default false`；Drizzle 生成迁移（不执行） |
| 查询 | `src/feature/agent-publish/application/usecases/queries.ts` | `listAgentPublishStates` 增投影 `memoryEnabled`；新增 `readAgentMemoryEnabled(agentId)`（缺行 false） |
| 服务 | `src/feature/agent-publish/application/usecases/service.ts` | 新增 `setAgentMemoryEnabled(agentId, enabled, operatorId)`：upsert + pino 留痕 |
| 管理端 API | `src/app/api/admin/agents/route.ts`、`[id]/route.ts` | GET 合并 `memoryEnabled`（预定义实例强制 false）；PATCH 写开关并回传 |
| 内网读端点 | `src/app/api/internal/agent-memory/route.ts` + `src/config/routes.ts` + `validation.ts` | 服务令牌守卫、`agentId` 必填、统一信封 `{ ok, data: { memoryEnabled } }` |
| 管理端契约/前端 | `admin/validation.ts`、`requests.ts`、`domain/agent-config.ts`、`store.ts`、`AgentBasicFields.tsx`、`admin.json` | 视图/请求类型加 `memoryEnabled`；diff 高亮；基础区加 Switch（`disabled || presetLock`，值 `?? false`）；`saveDraft` 带上开关；不新增页面/路由 |
| Python 取数 | `agent-service/adapters/memory.py` | `fetch_agent_memory_enabled(agent_id)`，经 `fetch_ok_data_service`，载荷形不符归 `LOAD_FAILED` |
| Python 记忆域 | `agent-service/agent_memory.py` | mem0 `AsyncMemory` 模块级懒单例（pgvector 直连独立库 + 本地 SQLite history + env 密钥）；`build_memory_middlewares(user_id, agent_id)` 返回内建 `Mem0Middleware(static_control, client=…, top_k=5, await_write=True, scope_search_by_agent=True)` 与 `FirstTurnMemoryMiddleware`；`agent_memory_last_seen` 表懒建（asyncpg）；`purge_user_memory(user_id)`；FastAPI `memory_router` |
| Python 装配 | `agent-service/app.py` | 工厂按开关追加记忆中间件；读开关/客户端构造失败留痕并跳过；挂载 `memory_router` |
| 配置/文档 | `compose.yaml`、`compose.dev.yaml`、`.env.example`、`agent-service/pyproject.toml`、ADR-0032/0034 | 记忆库 `studybuddy_memory` + `CREATE EXTENSION vector`；env 三项；`mem0ai` 钉 minor；ADR 条款修订 |

首轮固定注入不继承/覆写内建中间件私有方法（「禁止使用框架未公开 API」）：以独立 `MiddlewareBase` 公开钩子 `on_reply` + 公共 `AssistantMsg`/`HintBlock` 实现，与内建中间件共用同一 mem0 客户端；首轮允许同时出现内建每轮提示与首轮最近记忆提示。

## 3. 调用链

- **管理保存主线**：`AgentBasicFields Switch → store.setDraft → saveDraft（invalidAgentDraftKeys 通过）→ requests.fetchAdminUpdateAgent(PATCH) → withAdminApiContract → adminUpdateAgent(python) → upsertAgentModelBinding → setAgentMemoryEnabled → respondWith(view + memoryEnabled)`；失败时 store 置 `saveError`，表单保留草稿。
- **对话主线**：`chat trigger → agent-service 框架组装 agent → extra_agent_middlewares(user_id, agent_id, session_id) → fetch_agent_memory_enabled → 开启时挂 Mem0Middleware + FirstTurnMemoryMiddleware → on_reply：内建每轮 search/注入 → FirstTurn 判 ≥24h + get_all 注入 → 模型生成 → 内建同步 add → FirstTurn 更新 last_seen`。
- **清除主线（预留）**：`POST /internal/memory/purge（服务令牌）→ purge_user_memory → mem0 delete_all(user_id) + 删 last_seen 行`。

## 4. 错误传播

| 失败类别 | 传播与终点 |
| - | ---- |
| 管理端入参/权限 | 非管理员/无会话 → UNAUTHORIZED/FORBIDDEN 不触达下游；`memoryEnabled` 非布尔 → INVALID_INPUT + fieldErrors |
| 管理端业务/下游 | 预定义实例 → PRESET_IMMUTABLE；agent 缺失 → AGENT_MISSING；框架写成功但开关写失败 → SAVE_FAILED，UI 显示保存失败（与既有模型绑定写同风险，不做跨服务补偿） |
| 内网读端点 | 缺/错服务令牌 → 401 UNAUTHORIZED；缺 agentId → INVALID_INPUT；查询异常或载荷偏离 → 留痕 + LOAD_FAILED |
| Python 读开关 | `InternalApiError` → warning 留痕，按关闭处理（fail closed，BR-08），对话继续 |
| 记忆运行时 | mem0 检索/沉淀异常由内建中间件吞并留 warning/跳过；首轮中间件 get_all/last_seen/客户端构造异常逐段捕获留痕降级；均不阻断回复 |
| 清除端点 | 令牌不符 → 401；载荷非法 → 422；delete_all/清表失败 → 503 + 留痕，不静默成功 |

## 5. 门一补充裁定（2026-12-20）

- 预定义 agent 实例锁定关闭：管理端开关禁用、GET 强制 false、PATCH 被既有 PRESET_IMMUTABLE 拦截。
- 关闭开关仅停用（不检索、不注入、不沉淀），重新开启恢复原有记忆，不主动清空。
- 开关位于管理面板右侧配置表单基础区，随现有「保存」按钮整表单提交，无独立保存按钮。