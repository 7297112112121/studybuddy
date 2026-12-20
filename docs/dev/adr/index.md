---
title: 技术选型（ADR）
description: 学习陪伴伙伴的架构决策记录（ADR）索引
sidebar_position: 1
---

# 技术选型（ADR）

## 决策日志

| 编号 | 日期 | 决策 | 状态 |
| --- | --- | --- | --- |
| [0001](nextjs-fullstack-framework) | 2026-11-12 | 全栈框架：Next.js 16 | 已接受 |
| [0002](app-router) | 2026-11-12 | 路由：App Router | 已接受 |
| [0003](tailwindcss-4) | 2026-11-12 | 样式方案：Tailwind CSS 4 | 已接受 |
| [0004](shadcn-ui) | 2026-11-12 | 组件基础：shadcn/ui | 已接受 |
| [0005](postgresql-pgvector) | 2026-11-12 | 数据库：PostgreSQL 17 + pgvector | 已接受 |
| [0006](drizzle-orm) | 2026-11-12 | ORM：Drizzle ORM | 已接受 |
| [0007](redis) | 2026-11-12 | 缓存与临时态：Redis | 已接受 |
| [0009](zustand) | 2026-11-12 | 客户端状态：zustand | 已接受 |
| [0010](i18n) | 2026-11-12 | 国际化：next-intl（原提案 react-i18next） | 已接受 |
| [0011](eslint-prettier) | 2026-11-12 | 代码规范：ESLint + Prettier | 已接受 |
| [0012](vitest) | 2026-11-12 | 单元测试：Vitest | 已接受 |
| [0013](better-auth) | 2026-11-12 | 认证与会话：Better Auth（原提案 Auth.js / Clerk / 自建） | 已接受 |
| [0015](seaweedfs) | 2026-11-12 | 对象存储：SeaweedFS（原提案 RustFS / MinIO 替代方案） | 已接受 |
| [0016](docker-compose) | 2026-11-12 | 部署编排：Docker Compose 单机自托管 | 已接受 |
| [0017](playwright-e2e) | 2026-11-12 | E2E 测试：Playwright（补 ADR-0012 异步 RSC 盲区） | 已接受 |
| [0018](cicd-github-actions) | 2026-11-12 | CI/CD 流水线：GitHub Actions（生产 tag + required reviewers 放行；触发晋升与三环境映射） | 已接受 |
| [0020](tencent-tcr-registry) | 2026-11-12 | 镜像仓库：腾讯云 TCR 个人版（tag = 短 SHA + semver） | 已接受 |
| [0021](trivy-dependabot) | 2026-11-12 | 安全扫描：Trivy 镜像门禁 + Dependabot 依赖监听（每周 scheduled 复扫） | 已接受 |
| [0022](ci-secrets) | 2026-11-12 | CI 机密管理：分环境隔离与三层分界（应用机密零过 CI） | 已接受 |
| [0025](client-data-layer) | 2026-11-23 | 客户端数据层：Route Handler + Server Actions | 已取代（2026） |
| [0026](ci-path-filtering) | 2026-11-19 | CI 按变更路径裁剪：dorny/paths-filter（PR 层 + push master 层 job 级裁剪，兜底式全跑；修订 0022 白名单条款） | 已接受 |
| [0027](0027-deep-space-theme-background) | 2026-12-16（补录） | 深空主题与背景全站挂载：全站固定深空暗色主题 + 品牌色板派生语义 token + 背景层全站单源挂载（既往决策追溯补录，AXY-48 D-02） | 已接受 |
| [0029](agentscope) | 2026-11-23 | AI 服务框架：AgentScope 2.0（ReAct 循环/工具技能/长期记忆/多用户隔离内建，DeepSeek 一等支持） | 已接受 |
| [0030](sse-streaming) | 2026-11-23 | AI 流式链路：SSE 全链（Agent Service 会话流 → Next Route Handler 加工 → 前端打字机；不引入 WebSocket/gRPC） | 已接受 |
| [0031](ai-sdk-ui) | 2026-11-23 | AI UI 流式渲染：AI SDK（useChat + message parts 生成式 UI，transport 指向自有 Route Handler；不引入第二套聊天组件库） | 已接受 |
| [0032](agent-memory-mem0-pgvector) | 2026-11-23 | AI 长期记忆：Mem0 OSS + pgvector 落自有 PostgreSQL（条款级修订：修订记忆方案条款——mem0 后端替代向量记忆自对接预期） | 已接受 |
| [0033](store-centric-data-layer) | 2026-11-24 | 客户端数据层：store 居中 + 统一 HTTP 接口（取代 0025；修订 0009 条款——服务端数据入 store） | 已接受 |
| [0034](ai-persistence-boundary) | 2026-11-24 | AI 服务持久化边界：python 服务无持久层，持久化归 Next 业务逻辑层（修订 0029/0032 条款） | 已接受 |
| [0035](pino-logging) | 2026-11-25 | 服务端日志：pino（JSON 行写 stdout；技术报错归一前留痕；客户端不引入） | 已接受 |
| [0036](unit-test-coverage) | 2026-11-28 | 单测覆盖率：Vitest v8 provider（钉同版本；分母 src/** 减白名单；Job Summary 内嵌零外发；只报告不设阈值） | 已接受 |
| [0037](mutation-testing) | 2026-11-28 | 变异测试：StrykerJS（vitest-runner 版本互钉；CI 独立 job；Job Summary 零外发） | 已接受 |
| [0038](agent-service-httpx) | 2026-11-30 | agent-service HTTP 发起库：httpx（AsyncClient 唯一发起端；版本随 uv.lock；统一接口消费零镜像；凭据调用方注入） | 已接受 |
| [0039](chat-markdown-react-markdown) | 2026-12-02 | 聊天消息 markdown 渲染：react-markdown（渲染唯一；裸 HTML 默认转义；样式经 components 映射；仅 assistant 气泡；GFM 暂缓另评审） | 已接受 |
| [0040](agent-service-pytest) | 2026-12-08 | agent-service 测试基建：pytest + pytest-asyncio（auto 模式；dev 组不入运行镜像；不引第二框架） | 已接受 |
| [0041](0041-agent-service-redis-message-bus) | 2026-12-11 | agent-service 事件总线：RedisMessageBus（统一 REDIS_URL；新增 redis 依赖；自研/InMemory 否决） | 已接受 |
| [0042](0042-codemirror-6-editor) | 2026-12-12 | 代码编辑器：CodeMirror 6（minimalSetup 显式装配；不引 React 包装器） | 已接受 |
| [0043](0043-piston-code-execution) | 2026-12-13 | 代码执行环境：自托管 Piston（四档语言全支持；Isolate 沙箱 privileged 容器仅内网；禁公共执行 API） | 已接受 |
| [0044](0044-interactive-run-channel) | 2026-12-14 | 交互式运行通道：SSE 下行+POST 上行，Next 经 /api/v2/connect WebSocket 桥接 Piston（Node 内建 WS 客户端零依赖；run_cpu_time 承载累计执行上限；等待输入为呈现级判定） | 已接受 |
| [0045](0045-ai-state-event-stream) | 2026-12-15 | AI 开发状态事件流：ai-state 孤儿分支 append-only JSONL（CI 唯一写入者；重放即读；替代分支状态看板；修订 0022 写权限边界） | 已接受 |
| [0046](0046-word-text-extraction) | 2026-12-16 | 聊天附件 word 文本提取：mammoth(.docx) + word-extractor(.doc OLE) 双库组合（进程内纯 JS 零新增服务；解析抛错归失败态） | 已接受 |
| [0047](0047-pnpm-package-manager) | 2026-12-17 | 包管理器：pnpm 12（packageManager 钉 12.29.0；pnpm-workspace.yaml 为设置真源；pnpm-lock.yaml 接替 package-lock.json 进依赖文件纪律） | 已接受 |
| [0048](0048-ci-tiered-pipeline) | 2026-12-19 | CI 三档变更门控与并行阶段流水线（ci-tiers.json + classify-changes.mjs；门闸轮询阶段作业；变异测试迁至 mutation.yml；修订 0026/0037） | 已接受 |
| [0049](0049-chat-markdown-gfm) | 2026-12-20 | 聊天消息 markdown 渲染启用 GFM：remark-gfm（修订 ADR-0039 第 5 条；表格/删除线/待办清单/自动链接） | 已接受 |

## 现行技术栈速查

| ADR | 技术 | 硬约束（设计必须遵守） | 需回读全文的信号 |
| --- | --- | --- | --- |
| [0001](nextjs-fullstack-framework) | Next.js 16 | 实现细节以 `node_modules/next/dist/docs` 为准，不信训练记忆；cacheComponents 已启用 | 用到 Next 16 新 API 或缓存 / PPR 语义时 |
| [0002](app-router) | App Router | 请求级介入用 proxy.ts（仅 Node runtime），不是 middleware | 异步 params 或迁移 middleware 方案时 |
| [0003](tailwindcss-4) | Tailwind CSS 4 | 新增颜色 / 间距 / 圆角必须先进 `globals.css` 的 `@theme` 变量 | 手动切换暗色模式时 |
| [0004](shadcn-ui) | shadcn/ui | 组件源码复制进仓库，不整体升级、只按需 diff 上游 | 新增组件或同步上游时 |
| [0005](postgresql-pgvector) | PostgreSQL 17 + pgvector | 不引入独立向量库，向量与业务数据同库同事务 | 检索规模逼近百万级时 |
| [0006](drizzle-orm) | Drizzle ORM | 迁移经 drizzle-kit 生成 SQL 入库评审，禁手改 | rename 等破坏性变更需核对 SQL 时 |
| [0007](redis) | Redis 7 | 只存可重建 / 可过期数据，持久化事实以 PG 为准 | 涉队列、过期或可否丢失的判断时 |
| [0009](zustand) | zustand v5 | store 承载 UI 态与服务端数据客户端持有层，写入经统一接口；持久偏好走 URL / localStorage | 拆分 store 切片或处理失效编排时 |
| [0010](i18n) | next-intl | 单语言无路由前缀，缓存键必须含语言维度防串语言 | 需迁 `[lang]` 前缀或升级 Next 时 |
| [0011](eslint-prettier) | ESLint + Prettier | 格式全归 Prettier，ESLint 关格式类规则，CI 分步检查 | 引新 lint 工具或规则冲突时 |
| [0012](vitest) | Vitest | 异步 Server Components 不做单测，留 E2E 补位 | mock next/* 或测 RSC 时 |
| [0013](better-auth) | Better Auth | 会话 / 用户表落自有 PG（drizzleAdapter 同库迁移），守卫经 `auth.api.getSession` | 启新插件或改安全配置时 |
| [0015](seaweedfs) | SeaweedFS | 只走 S3 兼容 API + 预签名直传，内部端口仅绑内网 | 需高级 S3 特性（加密 / 对象锁）时 |
| [0016](docker-compose) | Docker Compose | 镜像钉版本禁 latest，应用服务保持无状态 | 多机扩容或反向代理选型时 |
| [0017](playwright-e2e) | Playwright | 只测关键旅程，LLM 调用一律 mock，对生产构建跑 | cacheComponents 导航断言或独立测试库时 |
| [0018](cicd-github-actions) | GitHub Actions | PR 作业零机密不部署；生产仅 v* tag 触发 + 人工放行 | 改流水线触发或部署通道时 |
| [0020](tencent-tcr-registry) | 腾讯云 TCR | 镜像 tag = 短 SHA，发版附加 semver | 配额受限或需内网拉取时 |
| [0021](trivy-dependabot) | Trivy + Dependabot | 推送前 Trivy 阻断 HIGH/CRITICAL，豁免须注明原因 | 需豁免漏洞或改扫描面时 |
| [0022](ci-secrets) | CI 机密管理 | 应用运行时机密零过 CI 只存服务器；action 钉完整 SHA；个人组织 action 例外须显式 ADR 评审 | 新增 CI 机密或引第三方 action 时 |
| [0026](ci-path-filtering) | dorny/paths-filter | PR 层与 push master 层裁剪；未命中显式跳过清单一律全跑（deploy 层跳过仅限镜像产物无差异清单），filter 与 .github/** 变更强制全跑 | 改 CI 触发面、新增顶层目录或升级该 action 时 |
| [0033](store-centric-data-layer) | store 居中数据层 | 业务组件只订阅 store，全部读写经统一接口（自写 Route Handler）进出，RSC 不直读服务层；错误经判别联合返回不抛裸异常；不引入 TanStack Query/SWR | 对接新业务域读写、处理 store 失效编排或评估客户端缓存库时 |
| [0029](agentscope) | AgentScope 2.0 | 模型接入一律经 Credential 配置切换，禁止代码硬编码提供方；版本钉 2.x minor，跨 minor 升级先核对 breaking change；用户隔离对接 Better Auth 会话，AI 侧不另建身份体系 | 启用新 Toolkit/Context 能力、更换记忆中间件或跨 minor 升级时 |
| [0030](sse-streaming) | SSE 全链 | python 侧用 Agent Service 会话事件流不自建协议；Next Route Handler 关闭代理缓冲；用户输入走普通 POST 不经流通道；双向实时需求出现时另立 ADR 不改造本通道 | 调通中转层缓冲/背压、前端重连续流或评估实时通道时 |
| [0031](ai-sdk-ui) | AI SDK | AI SDK 代码以随包安装、版本完全匹配的文档与源码为真源，禁止凭训练记忆书写；transport 指向自有 Route Handler，不用自带服务端实现；版本钉 minor，major 升级逐次评估；不引入第二套聊天组件库 | 写 AI SDK 代码、升级 major 或新增消息部件类型时 |
| [0032](agent-memory-mem0-pgvector) | AgentScope 记忆：Mem0 OSS | 记忆经内建 Mem0Middleware 承载 mem0 OSS 计算引擎，向量与历史存取经 Next 内网 API 落自有 PostgreSQL（python 无持久层）；不用托管平台，不引 ReMe/文件式与独立向量库；embedding 用智谱 Embedding-3（经 OpenAI 兼容端点，凭据走环境变量） | 记忆抽取/检索质量不足、存储适配层覆盖面存疑或 mem0 依赖升级时 |
| [0035](pino-logging) | pino | 服务端留痕唯一载体：JSON 行写 stdout，级别经 LOG_LEVEL 调节；不启用 transport/pretty；客户端留痕仍 console.error | 改日志形态、接观测平台或日志收集时 |
| [0036](unit-test-coverage) | Vitest coverage-v8 | provider 与 vitest 钉同版本；指标零外发；升级 vitest 必须同步升级 provider | 改覆盖率配置或升级 vitest 时 |
| [0037](mutation-testing) | StrykerJS | core 与 vitest-runner 版本互钉；只跑单测轨；报告零外发；升级 vitest 须核对兼容矩阵 | 落地/调整变异 job 或升级 Stryker/vitest 时 |
| [0038](agent-service-httpx) | agent-service HTTP 库 | 发起唯一经 httpx.AsyncClient，版本随 uv.lock；统一接口消费零镜像不建 pydantic 业务模型；会话凭据调用方注入不自持 | 改 HTTP 库、加第二发起通道或接统一接口新端点族时 |
| [0039](chat-markdown-react-markdown) | react-markdown | markdown 渲染唯一经 react-markdown；不启用 rehype-raw（裸 HTML 转义）；样式经 components 映射不引 typography 插件；仅 assistant 气泡渲染；GFM 经 ADR-0049 启用 remark-gfm | 换渲染库、改 GFM 插件或调安全边界时 |
| [0040](agent-service-pytest) | pytest + pytest-asyncio | python 侧单测唯一经 pytest，async 用例 auto 模式；dev 组依赖不入运行镜像；桩面=adapters 取数与框架构件，registry 为真值表；不引第二框架与覆盖率集成 | 改测试框架、加覆盖率工具或新增 python 测试目录时 |
| [0042](0042-codemirror-6-editor) | CodeMirror 6 | minimalSetup + 显式扩展限定功能面（自动缩进/高亮/软换行），不启用 autocomplete/closeBrackets/折叠；不引 React 包装器，自写容器持有 EditorView 生命周期；版本钉 minor，跨 minor 升级先核对 breaking change | 写编辑器扩展、调装配面或升级 CodeMirror 时 |
| [0043](0043-piston-code-execution) | 自托管 Piston | 执行唯一经 Piston HTTP API（run_timeout=10s、run_memory_limit 显式设定）；四档全支持；compose 独立服务 privileged 仅内网；镜像钉 tag；禁公共执行 API；WebSocket 交互端点归 AXY-42 另立 ADR | 写执行链路、调超时/限额、部署 Piston 或升级其镜像时 |
| [0044](0044-interactive-run-channel) | SSE+POST 交互通道 | 交互运行下行唯一经运行域 SSE 流、上行经 POST；Next↔Piston 桥接唯一经 /api/v2/connect WS（Node 内建客户端，部署面 Node≥22）；run_cpu_time=10s 承载累计执行上限；等待输入为桥接层呈现级判定，不构成提交/重跑门控；不改 chat SSE 通道本体 | 写交互运行链路、调桥接/会话参数或流端点时 |
| [0046](0046-word-text-extraction) | word 文本提取 | .docx 唯一经 mammoth（extractRawText），.doc 唯一经 word-extractor（getBody），版本钉 minor；解析包 try/catch，抛错归 failed 失败态不阻断消息；接入面唯一 extractAttachmentText | 回填 word 解析、调失败兜底或升级解析库时 |
| [0047](0047-pnpm-package-manager) | pnpm 12 | packageManager 钉 12.29.0，跨 major 升级先核对迁移指南；工作区与设置真源 pnpm-workspace.yaml（不读 package.json#pnpm 与非 auth .npmrc）；装依赖一律 --frozen-lockfile；lockfile 进依赖文件独立分支纪律；CI 引入唯一经 pnpm/action-setup 钉 SHA | 迁移 lockfile、调 workspace 设置或升级 pnpm 时 |
| [0048](0048-ci-tiered-pipeline) | CI 三档门控 + 并行阶段 | 清单真源 .github/ci-tiers.json，判定 scripts/ci/classify-changes.mjs；必需检查名不变（门闸轮询 + Docker build）；变异测试在 mutation.yml 增量跑；调整分片数须同步门闸预期作业名 | 改 CI 分档清单、阶段分片、变异触发或门闸轮询时 |
| [0049](0049-chat-markdown-gfm) | remark-gfm | 官方 GFM 插件，4.x minor 随 lockfile；修订 ADR-0039 第 5 条；仍禁 rehype-raw、仍手写 Tailwind 映射、仅 assistant 气泡 | 升 react-markdown 主版本或换 GFM 插件时 |
