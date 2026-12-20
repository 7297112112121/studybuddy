---
title: ADR-0029：AI 服务（agent-service）技术栈采用 AgentScope 2.0
description: AgentScope 2.0 框架 + Mem0 长期记忆 + 持久化边界 + httpx + pytest + RedisMessageBus
---

# ADR-0029：AI 服务（agent-service）技术栈采用 AgentScope 2.0

## 状态

已接受（2026-12-21 合并 ADR-0032、ADR-0034、ADR-0038、ADR-0040、ADR-0041；记忆与持久化条款 2026-12-20 经 AXY-57 修订）

## 日期

2026-11-23（2026-11-24 持久化边界；2026-11-30 httpx；2026-12-08 pytest；2026-12-11 RedisMessageBus；2026-12-20 记忆/持久化修订；2026-12-21 合并）

## 背景

- 需求：ReAct 循环、工具技能、长期记忆、隔离、多提供方（DeepSeek 等必备）；「开箱即用」为硬性偏好。
- python 服务与 Next.js 同 compose 编排。
- 长期记忆硬约束：多副本一致、SQL 可查、无独立备份面；框架为 AgentScope 2.0.12。
- 原方案 mem0 向量与 history 由 python 直连库，持久化分裂两个服务；单一流约束延伸至 AI 链路：Next 定位 BFF，python 为计算引擎。
- 读写分流主裁决落定查询/只读工具经内网 API 走 Next，`adapters/` 内网 client 需要异步 HTTP 发起能力；现有依赖不含 HTTP 发起端；调用面为 AgentScope 工具的 async 函数链，发起库须原生 async。
- `extra_agent_tools` 工厂存在分支语义（取数失败空清单、未注册 key 跳过、mcp 失败跳过、两臂正常装配），需要单测承载场景法用例；工厂与适配器均为 async 链，框架须原生支持 async 用例；主应用单测轨已定 Vitest，跨语言不可行，python 标准框架为 pytest。
- AXY-30 管家主动开口依赖跨会话投递(inbox+wake);InMemoryMessageBus 为单进程试点态,重启即失,前置架构裁决 5 明令「禁止试点态进生产」。
- AgentScope 2.0.12 自带 `RedisMessageBus`(Stream 队列原子 drain/回放日志/Pub-Sub wake),`create_app(message_bus)` 为必填参数,框架文档推荐形态即 `storage + RedisMessageBus`。
- Redis 为既有基础设施(ADR-0016,compose.dev.yaml 已含 Redis 7);python 侧缺 `redis` 客户端依赖,agentscope 以 extra `storage-redis` 提供。

## 决策

### 框架与模型接入（原 ADR-0029）

1. ReActAgent 承载推理循环，Toolkit 注册工具（含MCP）与技能；
2. 记忆用 Mem0Middleware（mem0 OSS，见下「长期记忆」条款）；
3. 启用用户/会话级隔离，对接 Better Auth；
4. 模型经 Credential 配置，禁止硬编码；
5. 钉 2.x minor，升级核对 breaking change。

### 长期记忆：Mem0（pgvector 后端）落自有 PostgreSQL（原 ADR-0032）

1. Mem0Middleware 承载 mem0 OSS（extra_agent_middlewares）；
2. vector/history 存取：记忆由 agent-service 直连同实例新建独立库 `studybuddy_memory`（启用 pgvector，共用 `studybuddy` 账号），独立于 Next 业务库与 AgentScope 框架库；history 用 agent-service 本地 SQLite，接受单副本约束（多副本前另议）——2026-12-20 AXY-57 修订：取消原「经 Next 内网 API 存取」条款；
3. llm 绑 DeepSeek，embedder 绑智谱 Embedding-3；不用 AgenticMemory/ReMe 与独立向量库；
4. 凭据经环境变量注入；依赖钉版 `mem0ai>=2.2.1,<2.3`、`psycopg[binary,pool]>=3.3.10,<3.4`；强制关闭 mem0 遥测（`MEM0_TELEMETRY=false`，禁止未经开发者同意对外上报）；
5. 记忆表结构归属记忆域（agent-service）：mem0 自建集合表与 `agent_memory_last_seen`；
6. 钉 mem0 minor，不足另立 ADR。

### 持久化边界：python 服务无持久层（原 ADR-0034）

1. python 不直连 PostgreSQL/Redis，不持数据库连接；2026-12-20 AXY-57 修订例外：长期记忆数据（向量/记忆记录/最近对话时间）允许 agent-service 直连同实例独立记忆库 `studybuddy_memory`，不经 Next 内网 API、不落 Next 业务库与 AgentScope 框架库；
2. 其余 AI 数据（会话/消息/RAG 语料）一律经 Next 内网 API 落业务逻辑层入库；记忆与 RAG 数据经同一通道读写与适配；
3. 记忆开关读取仍经 Next 内网只读端点（服务令牌守卫）；
4. 凭据经环境变量注入。

### HTTP 发起库：httpx（原 ADR-0038）

1. 发起唯一：python 侧 HTTP 一律经 `httpx.AsyncClient`，不引入第二发起库；
2. 版本随 uv.lock，不手工钉版；
3. 统一接口消费零镜像：响应 `{ok}` 判别联合按 JSON 直取载荷，不建 pydantic 业务模型（pydantic 仅限 AI 协议面）；
4. 会话凭据由调用方注入（Cookie 头透传），client 不自持身份。

### 测试基建：pytest + pytest-asyncio（原 ADR-0040）

1. 框架唯一：pytest；async 经 pytest-asyncio（`asyncio_mode = "auto"`，不写装饰器）；
2. 版本随 uv.lock，归入 `[dependency-groups] dev`，不入运行镜像；
3. 测试目录 `agent-service/tests/`，桩接边界：adapters 取数与框架构件（MCPClient）为桩面，registry 为真值表；
4. 不引入第二测试框架、不做覆盖率集成。

### 事件总线：RedisMessageBus（原 ADR-0041）

1. 总线唯一:python 侧事件总线一律 `RedisMessageBus`,不引入第二总线实现;
2. 依赖经 `agentscope[storage-redis]` 引入 `redis` 包,版本随 uv.lock;
3. 连接统一 `REDIS_URL` 环境变量(与 Next 侧 ADR-0016 同源变量,URL 形拆解为总线构造参数);
4. 持久化边界不变(见上「持久化边界」条款):总线只承载传输态,业务持久化仍归 Next。

## 备选方案

### Pydantic AI
- 优点：提供方最全。
- 缺点：记忆与隔离不在盒内。
- 否决原因：与「开箱即用」冲突。

### OpenAI Agents SDK
- 优点：开箱即用。
- 缺点：一等支持仅 OpenAI。
- 否决原因：多提供方是硬约束。

### LangGraph
- 优点：自由度最高。
- 缺点：基建需自行组装。
- 否决原因：组装成本与偏好冲突。

### Microsoft Agent Framework
- 优点：Azure 一等支持。
- 缺点：生态中心在 Azure。
- 否决原因：部署无 Azure 依赖。

### ReMe + pgvector 透传
- 优点：同样落库。
- 缺点：第三方透传，有 open 缺陷。
- 否决原因：一等程度低。

### AgenticMemoryMiddleware
- 优点：一等内建，零新增依赖。
- 缺点：文件态。
- 否决原因：与硬约束全部冲突。

### 自建记忆中间件
- 优点：读写受控。
- 缺点：全链路自建。
- 否决原因：违背「开箱即用」。

### 维持 python 直连数据库
- 优点：mem0 官方 pgvector 后端可用。
- 缺点：持久化路径分裂，写入无收拢点。
- 否决原因：与单一流约束冲突。

### python 自持文件态存储
- 优点：无跨服务往返。
- 缺点：多副本不一致、不可 SQL 查询。
- 否决原因：与记忆方案硬约束冲突。

### 标准库 urllib
- 优点：零依赖。
- 缺点：同步 API，async 需 `asyncio.to_thread` 包装，超时、连接复用、重定向均需手搓。
- 否决原因：维护成本高于成熟异步 client，已有 fastapi 生态下零依赖收益不成立。

### unittest（标准库）
- 优点：零依赖。
- 缺点：async 支持繁琐，桩接/参数化插件弱。
- 否决原因：场景法用例桩接与参数化成本显著更高。

### 继续用 InMemoryMessageBus
- 优点:零依赖、零配置。
- 缺点:重启丢投递,单进程天花板,违反裁决 5 的生产前置条件。
- 否决原因:主动开口的触发可靠性是产品核心语义,不可建立在易失传输上。

### 自研总线
- 否决原因:框架自带实现与框架 inbox/wake 语义原子对齐,自研需重新对齐协议,收益不成立。

## 后果

### 正面
- 能力点全部内建承载。
- 记忆落库，备份随库覆盖；计算零自建。
- 业务持久化单一归口，审计与迁移单点收拢（记忆域独立库为 2026-12-20 修订例外）；python 无状态化，扩缩容无数据面。
- async 链路有唯一异步发起入口；工厂分支语义有单测承载。
- 投递不因服务重启丢失;多进程水平扩展留有通路;wake 经 Pub/Sub 低延迟。

### 负面
- 黑盒面大，定制需读源码。
- 新增 mem0 依赖与智谱密钥；适配层是自维护代码。
- 需实现内网 API 存储适配层；每次记忆读写多一跳内网 HTTP。
- python 依赖侧新增 httpx；dev 依赖组新增 pytest/pytest-asyncio。
- python 侧新增 `redis` 依赖;Redis 成为投递链可用性依赖(既有基础设施单点,监控面已有连接异常留痕)。

### 风险
- mem0 记忆质量需实现期验证；mem0 迭代快，钉 minor；万条级检索性能未验证。
- 适配层对 mem0 检索算子覆盖面待核对。
- 载荷不建模型，schema 变更需 python 侧手动同步。
- 桩接边界需随工厂与适配器演进同步维护。
- 框架 wake 为 Pub/Sub best-effort(订阅前发布的唤醒丢失):缓解策略(inbox 持久+补投)由 AXY-30 编排承载(TR-01/C-04),总线层不重复兜底。