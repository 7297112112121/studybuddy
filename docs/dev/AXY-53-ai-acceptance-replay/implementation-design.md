# 核心实现设计方案: AXY-53 AI 功能验收录制回放与诊断闭环

> 来源: `docs/product/AXY-53-ai-acceptance-replay/proposal.md`(v1.0 approved)与附录;本方案经门二确认后落盘,随第 8 步设计产出提交。

## 1. 数据流向

### 1.1 录制路径(人工或 AI 驱动验收)

1. 开发者在本机写授权清单 `reports/ai-acceptance/<scenario>/authorization.json`（场景、允许的模型配置/模型、上游地址、真实调用上限、补录开关、任务标识）。
2. 管理端模型配置 `baseUrl` 指向本地代理（`http://127.0.0.1:<代理端口><原路径前缀>`），provider 上游地址由代理启动参数指定。
3. agent-service 模型调用经凭据 `base_url` 出站（`openai.AsyncClient`/`httpx`，DashScope 走 OpenAI 兼容端点）→ 本地代理。
4. 代理校验场景、模型、操作者、用途与授权清单 → 计数 → `httpx.AsyncClient.stream` 转发真实上游 → 响应逐块透传调用方（SSE 分片保持顺序与边界）→ 完成后写入脱敏录制条目（JSONL）、更新 `manifest.json`、追加 `events.jsonl`（EV-01/EV-02/EV-03）。

### 1.2 回放路径

1. 代理启动时加载场景录制文件，按请求指纹建立按序消费队列。
2. 收到模型请求：解析请求体 → 脱敏易变字段（UUID、32 位十六进制会话标识、ISO 时间戳占位）→ 规范化 → 计算 SHA-256 指纹。
3. 命中：按录制顺序取出对应响应，保持状态码、`content-type`、响应体/SSE 分片顺序返回；全程不发起上游网络调用。
4. 未命中：若场景内仍有未消费的候选录制条目，则比较规范化请求并输出字段级差异（失配）；否则输出缺失请求摘要（含脱敏后的模型、消息摘要、路径）；两种情形均写 EV-05 并失败返回，不返回旧响应、不回落真实调用。

### 1.3 授权补录路径

1. `backfill` 模式装载回放逻辑；缺失请求先校验授权清单（场景、模型、`allowBackfill`、累计真实调用次数上限、操作者与用途）。
2. 通过：真实调用上游并流式返回，写 EV-06、递增计数、追加录制条目；不通过：写 EV-07 并拒绝，不转发、不计数。
3. 已录制请求仍走回放，不产生真实调用。

### 1.4 诊断聚合路径

`bundle` 子命令只读加载场景目录（`manifest.json`、`recording.jsonl`、`events.jsonl`），按需经既有 Next 会话消息读取接口（带用户 Cookie）或会话导出文件补充会话消息/事件，纳入可选 UI 证据目录（Playwright trace/截图/console），输出 `reports/ai-acceptance/<scenario>/bundle-<ts>/`（manifest、录制文件、会话导出、UI 证据清单）。只读源文件，不修改录制与事件。

## 2. 模块分工

新增开发工具目录 `scripts/ai-acceptance/`（不改 `src/`、`agent-service/` 产品代码，不改数据库/迁移/API/前端）：

| 模块 | 职责与落点 |
| --- | --- |
| `scripts/ai-acceptance/cli.py` | 命令行入口：`proxy`（`--mode record/replay/backfill`、`--scenario`、`--port`、`--upstream`、`--auth`、`--operator`、`--purpose`）与 `bundle`（`--scenario`、可选会话源与 UI 证据目录） |
| `scripts/ai-acceptance/proxy.py` | ASGI 应用与请求分发；三种模式处理；流式转发与回放；错误响应与响应头 |
| `scripts/ai-acceptance/recording.py` | 录制文件 JSONL 读写、追加、按请求指纹的按序消费、条目数据校验 |
| `scripts/ai-acceptance/fingerprint.py` | 脱敏（UUID/ISO 时间戳占位）、规范化、SHA-256 指纹、失配差异摘要与缺失请求摘要 |
| `scripts/ai-acceptance/authorization.py` | 授权清单加载/校验、模型/场景/上限判定、真实调用计数持久化、操作者与用途记录 |
| `scripts/ai-acceptance/events.py` | 场景领域事件 EV-01~EV-08 追加与读取（events.jsonl） |
| `scripts/ai-acceptance/bundle.py` | 只读诊断聚合：场景文件 + 会话源 + UI 证据 → bundle 目录与 manifest |
| `scripts/ai-acceptance/tests/` | pytest 测试（复用 agent-service venv 的 Python 与 pytest） |
| `scripts/README.md` | 契约表新增 `ai-acceptance` 工具调用方式与关键输出 |

工具运行环境：复用 `agent-service/.venv` 的 Python（`fastapi`/`httpx`/`uvicorn`/`pydantic`/`pytest` 已在依赖内），不新增第三方依赖。所有录制与诊断产物落本机 `reports/ai-acceptance/<scenario>/`（`reports/` 已 gitignore，不入库）。授权清单、录制与诊断材料不含模型密钥/鉴权头（写入前剥离）。

## 3. 调用链

- **代理录制主线**：`cli.py proxy --mode record` → `proxy.py` 启动 ASGI → 请求到达 → `authorization.py` 校验（场景/模型/计数/操作者/用途）→ `httpx.AsyncClient.stream` 上游 → 流式透传并收集分片 → `recording.py` 追加脱敏条目 → `manifest/events` 更新。
- **代理回放主线**：`cli.py proxy --mode replay` → `proxy.py` → `fingerprint.py` 计算指纹 → `recording.py` 按序命中返回 / 差异失配 / 缺失摘要 → `events.py`（EV-04/EV-05）记录。
- **代理补录主线**：`cli.py proxy --mode backfill` → 回放逻辑 → 缺失时 `authorization.py` 校验与计数 → 真实调用并追加录制（EV-06）或拒绝（EV-07）。
- **诊断主线**：`cli.py bundle --scenario ...` → `bundle.py` 只读场景文件 → 可选既有 Next 会话消息接口/导出文件 + UI 证据 → 输出 bundle 与 manifest。
- **产品链路（不改动，仅接入说明）**：浏览器（人工或 AI 驱动 Playwright）→ Next `/api/chat` → agent-service → 模型凭据 `base_url` → 本地代理；简答批改、领域事件桥、后台投递同样经凭据 `base_url` 出站。

## 4. 错误传播

| 失败类别 | 传播路径与终点 |
| --- | --- |
| 启动/配置错误（非法参数、授权清单缺失/格式错误、场景缺失） | CLI 非 0 退出 + stderr 摘要；代理不启动，不产生真实调用 |
| 授权拒绝（清单外模型/场景、缺操作者/用途、超次数上限） | 代理返回 403 + JSON 错误体与响应头含原因，写 EV-07；不向上游转发 |
| 回放失配（请求指纹不同） | 代理返回 502 + `x-ai-acceptance-result: mismatch` + 差异摘要（脱敏），写 EV-05；不返回旧响应、不调用真实模型 |
| 回放缺失（无匹配录制且无可用条目） | 代理返回 502 + `x-ai-acceptance-result: missing` + 缺失请求摘要（脱敏），写 EV-05；不调用真实模型 |
| 录制/补录时上游异常或流中断 | 上游状态/错误原样传播给调用方；不写入不完整录制条目；事件记录错误摘要 |
| 诊断聚合输入缺失（场景不存在、指定会话但读取失败） | CLI 非 0 退出 + stderr 原因；不生成半成品 bundle；源文件只读不改 |

## 5. 关键裁决与实现约束

- D-01（门二）：工具落点 `scripts/ai-acceptance/`，复用 agent-service Python 运行时，不新增第三方依赖；产品代码零改动。
- D-02（门二）：代理按原始 HTTP 透传，路径与查询串原样转发；模型配置 `baseUrl` 仅改地址指向本机代理，不改任何产品代码。
- D-03（门二）：回放默认即时返回录制分片（不重排、不重写）；保留状态码与 `content-type`；错误用 502 + `x-ai-acceptance-result` 区分 mismatch/missing。2026-12-20 真实集成验证补充（提出者确认）：AgentScope 在 system prompt 注入 32 位十六进制 session id，指纹脱敏需覆盖该形态，否则新会话回放必失配。
- D-04（门二）：授权清单落本机场景目录；真实调用计数持久化到场景 manifest/计数文件；操作者（human/ai）与用途（acceptance/ai-self-test）由启动参数传入并每次调用记录。
- 测试与纪律：不跑全量测试；非开发者明确批准禁用真实模型 API 测试；单元/接口测试使用本地假上游或纯函数测试，不连接真实 provider；工具代码按脚本黑盒纪律纳入 `scripts/README.md` 契约表。
- 既有接口与数据表不变：复用既有模型配置 `baseUrl`、会话消息读取接口、`reports/` 目录与 `.worktree-ports` 端口分配；不读框架私有表、不改迁移、不新增产品依赖。