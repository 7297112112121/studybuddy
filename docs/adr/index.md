---
title: 技术选型（ADR）
description: 学习陪伴伙伴的架构决策记录（ADR）索引
sidebar_position: 1
---

# 技术选型（ADR）

## 决策日志

| 编号 | 日期 | 决策 | 状态 |
| --- | --- | --- | --- |
| [0001](nextjs-fullstack-framework) | 2026-11-12 | 全栈框架：Next.js 16 + App Router（合并原 ADR-0002；proxy 请求级介入） | 已接受 |
| [0002](app-router) | 2026-11-12 | 路由：App Router（已合并至 ADR-0001） | 已合并至 ADR-0001 |
| [0003](tailwindcss-4) | 2026-11-12 | 样式方案：Tailwind CSS 4 | 已接受 |
| [0004](shadcn-ui) | 2026-11-12 | 组件基础：shadcn/ui | 已接受 |
| [0005](postgresql-pgvector) | 2026-11-12 | 数据库：PostgreSQL 17 + pgvector（已合并至 ADR-0016） | 已合并至 ADR-0016 |
| [0006](drizzle-orm) | 2026-11-12 | ORM：Drizzle ORM | 已接受 |
| [0007](redis) | 2026-11-12 | 缓存与临时态：Redis（已合并至 ADR-0016） | 已合并至 ADR-0016 |
| [0009](zustand) | 2026-11-12 | 客户端状态：zustand（已合并至 ADR-0033） | 已合并至 ADR-0033 |
| [0010](i18n) | 2026-11-12 | 国际化：next-intl（原提案 react-i18next） | 已接受 |
| [0011](eslint-prettier) | 2026-11-12 | 代码规范：ESLint + Prettier | 已被 ADR-0051 取代 |
| [0012](vitest) | 2026-11-12 | 单元测试：Vitest + v8 覆盖率 + StrykerJS 变异（合并原 ADR-0036、0037） | 已接受 |
| [0013](better-auth) | 2026-11-12 | 认证与会话：Better Auth（原提案 Auth.js / Clerk / 自建） | 已接受 |
| [0015](seaweedfs) | 2026-11-12 | 对象存储：SeaweedFS（已合并至 ADR-0016） | 已合并至 ADR-0016 |
| [0016](docker-compose) | 2026-11-12 | 基础设施与部署编排：Docker Compose + PostgreSQL 17/pgvector + Redis 7 + SeaweedFS（合并原 ADR-0005、0007、0015） | 已接受 |
| [0017](playwright-e2e) | 2026-11-12 | E2E 测试：Playwright（补 ADR-0012 异步 RSC 盲区） | 已接受 |
| [0018](cicd-github-actions) | 2026-11-12 | CI/CD 流水线：GitHub Actions + TCR 镜像 + Trivy/Dependabot + CI 机密分界 + 路径裁剪/三档门控（合并原 ADR-0020、0021、0022、0026、0045、0048；ai-state 部分 2026-12-24 由 ADR-0054 取代） | 已接受 |
| [0020](tencent-tcr-registry) | 2026-11-12 | 镜像仓库：腾讯云 TCR 个人版（已合并至 ADR-0018） | 已合并至 ADR-0018 |
| [0021](trivy-dependabot) | 2026-11-12 | 安全扫描：Trivy 镜像门禁 + Dependabot 依赖监听（已合并至 ADR-0018） | 已合并至 ADR-0018 |
| [0022](ci-secrets) | 2026-11-12 | CI 机密管理：分环境隔离与三层分界（已合并至 ADR-0018） | 已合并至 ADR-0018 |
| [0025](client-data-layer) | 2026-11-23 | 客户端数据层：Route Handler + Server Actions（已取代，已合并至 ADR-0033） | 已合并至 ADR-0033 |
| [0026](ci-path-filtering) | 2026-11-19 | CI 按变更路径裁剪：dorny/paths-filter（已合并至 ADR-0018） | 已合并至 ADR-0018 |
| [0027](deep-space-theme-background) | 2026-12-16（补录） | 深空主题与背景全站挂载：全站固定深空暗色主题 + 品牌色板派生语义 token + 背景层全站单源挂载（既往决策追溯补录，AXY-48 D-02） | 已接受 |
| [0029](agentscope) | 2026-11-23 | AI 服务（agent-service）技术栈：AgentScope 2.0 + Mem0 长期记忆 + 持久化边界 + httpx + pytest + RedisMessageBus（合并原 ADR-0032、0034、0038、0040、0041） | 已接受 |
| [0030](sse-streaming) | 2026-11-23 | AI 流式链路：SSE 全链 + AI SDK UI 渲染（合并原 ADR-0031；不引入 WebSocket/gRPC） | 已接受 |
| [0031](ai-sdk-ui) | 2026-11-23 | AI UI 流式渲染：AI SDK（已合并至 ADR-0030） | 已合并至 ADR-0030 |
| [0032](agent-memory-mem0-pgvector) | 2026-11-23 | AI 长期记忆：Mem0 OSS + pgvector（已合并至 ADR-0029） | 已合并至 ADR-0029 |
| [0033](store-centric-data-layer) | 2026-11-24 | 客户端数据层：store 居中 + 统一 HTTP 接口（合并原 ADR-0009、0025；修订 0009 条款——服务端数据入 store） | 已接受 |
| [0034](ai-persistence-boundary) | 2026-11-24 | AI 服务持久化边界：python 无持久层（已合并至 ADR-0029） | 已合并至 ADR-0029 |
| [0035](pino-logging) | 2026-11-25 | 服务端日志：pino（JSON 行写 stdout；技术报错归一前留痕；客户端不引入） | 已接受 |
| [0036](unit-test-coverage) | 2026-11-28 | 单测覆盖率：Vitest v8 provider（已合并至 ADR-0012） | 已合并至 ADR-0012 |
| [0037](mutation-testing) | 2026-11-28 | 变异测试：StrykerJS（已合并至 ADR-0012） | 已合并至 ADR-0012 |
| [0038](agent-service-httpx) | 2026-11-30 | agent-service HTTP 发起库：httpx（已合并至 ADR-0029） | 已合并至 ADR-0029 |
| [0039](chat-markdown-react-markdown) | 2026-12-02 | 聊天消息 markdown 渲染：react-markdown + remark-gfm（合并原 ADR-0049） | 已接受 |
| [0040](agent-service-pytest) | 2026-12-08 | agent-service 测试基建：pytest + pytest-asyncio（已合并至 ADR-0029） | 已合并至 ADR-0029 |
| [0041](agent-service-redis-message-bus) | 2026-12-11 | agent-service 事件总线：RedisMessageBus（已合并至 ADR-0029） | 已合并至 ADR-0029 |
| [0042](codemirror-6-editor) | 2026-12-12 | 代码编辑器：CodeMirror 6（minimalSetup 显式装配；不引 React 包装器） | 已接受 |
| [0043](piston-code-execution) | 2026-12-13 | 代码执行环境与交互式运行通道：自托管 Piston + SSE+POST 与 connect 桥接（合并原 ADR-0044） | 已接受 |
| [0044](interactive-run-channel) | 2026-12-14 | 交互式运行通道：SSE 下行+POST 上行（已合并至 ADR-0043） | 已合并至 ADR-0043 |
| [0045](ai-state-event-stream) | 2026-12-15 | AI 开发状态事件流：ai-state 孤儿分支（原内容已合并至 ADR-0018；运行时已被 ADR-0054 取代） | 已被 ADR-0054 取代 |
| [0046](word-text-extraction) | 2026-12-16 | 聊天附件 word 文本提取：mammoth(.docx) + word-extractor(.doc OLE) 双库组合 | 已接受 |
| [0047](pnpm-package-manager) | 2026-12-17 | 包管理器：pnpm 12（packageManager 钉 12.29.0；pnpm-workspace.yaml 为设置真源；pnpm-lock.yaml 接替 package-lock.json 进依赖文件纪律） | 已接受 |
| [0048](ci-tiered-pipeline) | 2026-12-19 | CI 三档变更门控与并行阶段流水线（已合并至 ADR-0018） | 已合并至 ADR-0018 |
| [0049](chat-markdown-gfm) | 2026-12-20 | 聊天消息 markdown 渲染启用 GFM：remark-gfm（已合并至 ADR-0039） | 已合并至 ADR-0039 |
| [0050](ai-observability-self-built-context-snapshot) | 2026-12-21 | AI 可观测：自研模型调用上下文快照并集成管理端（不引外部平台/新容器；仅完整 token 上下文，不做成本计算） | 已接受 |
| [0051](biome-replace-eslint-prettier) | 2026-12-23 | 代码规范：Biome 替代 ESLint + Prettier（单工具 lint + 格式化，关闭 organizeImports，记录未覆盖规则） | 已接受 |
| [0052](typescript-7-native-compiler) | 2026-12-23 | TypeScript 升级至 7.1.2（原生编译器；根应用与 studybuddyui，website 保持 6.x） | 已接受 |
| [0053](pdf-text-extraction) | 2026-12-23 | 课表 PDF 文本提取：pdfjs-dist 6.5.438（Node legacy 构建 + 本地 cMaps/标准字体；坐标经 viewport 变换归一） | 已接受 |
| [0054](taskview-task-management) | 2026-12-24 | AI 开发任务管理：TaskView 手动/AI 登记替代 ai-state 事件流；移除 GitHub Actions 自动登记/准入/准出 | 已接受 |
| [0056](mcp-official-sdk) | 2026-12-25 | AI 通道 MCP：@modelcontextprotocol/server 2.4（apps/pm 内置 /api/mcp streamable HTTP，复用 Bearer token 认证，工具参数复用两域 zod，直调应用层用例） | 已接受 |
| [0057](server-cache-aside-write-around) | 2026-12-25 | 服务端缓存：Cache-Aside + Write-Around（TTL 兜底 + 写后删键；仅 apps/web 服务层） | 已接受 |

## 现行技术栈速查

| ADR | 技术 | 硬约束（设计必须遵守） | 需回读全文的信号 |
| --- | --- | --- | --- |
| [0001](nextjs-fullstack-framework) | Next.js 16 + App Router | 实现细节以 `node_modules/next/dist/docs` 为准，不信训练记忆；cacheComponents 已启用；全部路由 App Router 不混用 Pages Router；请求级介入用 proxy.ts（仅 Node runtime），不是 middleware | 用到 Next 16 新 API 或缓存 / PPR 语义、异步 params 或迁移 middleware 方案时 |
| [0003](tailwindcss-4) | Tailwind CSS 4 | 新增颜色 / 间距 / 圆角必须先进 `globals.css` 的 `@theme` 变量 | 手动切换暗色模式时 |
| [0004](shadcn-ui) | shadcn/ui | 组件源码复制进仓库，不整体升级、只按需 diff 上游 | 新增组件或同步上游时 |
| [0006](drizzle-orm) | Drizzle ORM | 迁移经 drizzle-kit 生成 SQL 入库评审，禁手改 | rename 等破坏性变更需核对 SQL 时 |
| [0010](i18n) | next-intl | 单语言无路由前缀，缓存键必须含语言维度防串语言 | 需迁 `[lang]` 前缀或升级 Next 时 |
| [0051](biome-replace-eslint-prettier) | Biome | lint 与格式化统一由 `biome.json` 承载（`preset: none` + 迁移规则）；关闭 `organizeImports`；formatter 对齐原 Prettier 选项；版本精确钉；未覆盖的 Next 专属与 React Compiler 规则见 ADR | 新增/调整 lint 规则、升级 Biome、格式化差异或补位未覆盖规则时 |
| [0052](typescript-7-native-compiler) | TypeScript 7.1 | 根应用与 `studybuddyui` 精确钉 `7.1.2`；Next 走默认 `useTypeScriptCli`；不装 TS 6 兼容别名；`website` 保持 6.x；Biome 语法基线为 TS 5.9/ES2024 | 升级 TypeScript、引入新语法、Next/工具链依赖 TS API 或改造 website 时 |
| [0012](vitest) | Vitest + coverage-v8 + StrykerJS | 异步 Server Components 不做单测，留 E2E 补位；coverage provider 与 vitest 钉同版本、升级必须同步；变异 core 与 vitest-runner 版本互钉、只跑单测轨、报告零外发、CI 独立 job 在 mutation.yml 增量跑 | mock next/* 或测 RSC、改覆盖率配置/变异 job 或升级 vitest/Stryker 时 |
| [0013](better-auth) | Better Auth | 会话 / 用户表落自有 PG（drizzleAdapter 同库迁移），守卫经 `auth.api.getSession` | 启新插件或改安全配置时 |
| [0016](docker-compose) | Docker Compose 基础设施栈 | 单机 compose 编排，镜像钉版本禁 latest，应用服务保持无状态，内部只绑内网；PostgreSQL 17 + pgvector 为唯一持久化主库（不引独立向量库）；Redis 7 只存可重建/可过期数据，持久化事实以 PG 为准；SeaweedFS 只走 S3 兼容 API + 预签名直传 | 多机扩容、反向代理选型、换存储引擎、高级 S3 特性或升级 PG/Redis 时 |
| [0017](playwright-e2e) | Playwright | 只测关键旅程，LLM 调用一律 mock，对生产构建跑 | cacheComponents 导航断言或独立测试库时 |
| [0018](cicd-github-actions) | GitHub Actions + TCR + Trivy/Dependabot + 变更门控 | PR 作业零机密不部署；生产仅 v* tag 触发 + 人工放行；镜像 tag = 短 SHA，发版附加 semver；Trivy 阻断 HIGH/CRITICAL，action 钉完整 SHA（例外须 ADR 评审）；应用运行时机密零过 CI 只存服务器；三档门控清单真源 .github/ci-tiers.json、判定 classify-changes.mjs、必需检查名不变、变异测试迁 mutation.yml | 改流水线触发/部署通道、新增 CI 机密或第三方 action、改分档清单/阶段分片/门闸轮询时 |
| [0054](taskview-task-management) | TaskView 手动/AI 任务管理 | TaskView 项目 `study-buddy` 为任务状态与依赖唯一真源；标题 `[TYPE-N]`、类型标签、依赖图、状态 TODO/In Progress/Done = pending/admitted/exited；移除 ai-state workflows/脚本；状态变更仅经 `scripts/taskview/` 或 MCP；token 只存本机未入库配置；不开放公网 | 改任务状态机、编号规则、依赖语义或 TaskView 接入方式时 |
| [0029](agentscope) | AgentScope 2.0 + agent-service 技术栈 | 模型接入一律经 Credential 配置禁止硬编码；版本钉 2.x minor，跨 minor 升级先核对 breaking change；用户隔离对接 Better Auth；记忆经 Mem0Middleware（mem0 OSS）落独立库 studybuddy_memory（agent-service 直连，history 本地 SQLite 单副本），embedder 智谱 Embedding-3，遥测强制关闭；python 无持久层（记忆例外），其余 AI 数据经 Next 内网 API；HTTP 唯一 httpx；单测 pytest + pytest-asyncio（auto，dev 组不入运行镜像）；总线唯一 RedisMessageBus（REDIS_URL） | 启用新 Toolkit/Context 能力、换记忆中间件、跨 minor 升级或改 python 依赖/测试/总线时 |
| [0030](sse-streaming) | SSE 全链 + AI SDK | python 侧用 Agent Service 会话事件流不自建协议；Next Route Handler 关闭代理缓冲；用户输入走普通 POST 不经流通道；前端 useChat + message parts，transport 指向自有 Route Handler，不引入第二套聊天组件库；AI SDK 代码以随包版本匹配文档为真源；双向实时需求出现时另立 ADR 不改造本通道 | 调通中转层缓冲/背压、前端重连续流、写 AI SDK 代码或升级 major 时 |
| [0033](store-centric-data-layer) | store 居中数据层（zustand） | 业务组件只订阅 store，全部读写经统一接口（自写 Route Handler）进出，RSC 不直读服务层；持有层 zustand v5 切片、选择器订阅 + shallow；持久偏好走 URL / localStorage；错误经判别联合返回不抛裸异常；不引入 TanStack Query/SWR | 对接新业务域读写、处理 store 失效编排或评估客户端缓存库时 |
| [0035](pino-logging) | pino | 服务端留痕唯一载体：JSON 行写 stdout，级别经 LOG_LEVEL 调节；不启用 transport/pretty；客户端留痕仍 console.error | 改日志形态、接观测平台或日志收集时 |
| [0039](chat-markdown-react-markdown) | react-markdown + remark-gfm | markdown 渲染唯一经 react-markdown；不启用 rehype-raw（裸 HTML 转义）；样式经 components 映射手写 Tailwind 不引 typography 插件；仅 assistant 气泡渲染；GFM 经 remark-gfm 启用（表格/删除线/待办清单/自动链接） | 换渲染库、改 GFM 插件或调安全边界时 |
| [0042](codemirror-6-editor) | CodeMirror 6 | minimalSetup + 显式扩展限定功能面（自动缩进/高亮/软换行），不启用 autocomplete/closeBrackets/折叠；不引 React 包装器，自写容器持有 EditorView 生命周期；版本钉 minor，跨 minor 升级先核对 breaking change | 写编辑器扩展、调装配面或升级 CodeMirror 时 |
| [0043](piston-code-execution) | 自托管 Piston + 交互运行通道 | 执行唯一经 Piston HTTP API（run_timeout=10s、run_memory_limit 显式设定），四档语言全支持；compose 独立服务 privileged 仅内网，镜像钉 tag，禁公共执行 API；交互运行下行 SSE+上行 POST，Next 经 /api/v2/connect WS 桥接（Node 内建客户端，Node≥22）；run_cpu_time=10s 承载累计执行上限，等待输入为呈现级判定，不改 chat SSE 通道 | 写执行/交互链路、调超时限额、部署 Piston 或升级镜像时 |
| [0046](word-text-extraction) | word 文本提取 | .docx 唯一经 mammoth（extractRawText），.doc 唯一经 word-extractor（getBody），版本钉 minor；解析包 try/catch，抛错归 failed 失败态不阻断消息；接入面唯一 extractAttachmentText | 回填 word 解析、调失败兜底或升级解析库时 |
| [0047](pnpm-package-manager) | pnpm 12 | packageManager 钉 12.29.0，跨 major 升级先核对迁移指南；工作区与设置真源 pnpm-workspace.yaml（不读 package.json#pnpm 与非 auth .npmrc）；装依赖一律 --frozen-lockfile；lockfile 进依赖文件独立分支纪律；CI 引入唯一经 pnpm/action-setup 钉 SHA | 迁移 lockfile、调 workspace 设置或升级 pnpm 时 |
| [0050](ai-observability-self-built-context-snapshot) | 自研模型调用上下文快照 | 仅采集模型调用完整 token 上下文并集成管理端；不引入外部可观测平台或新容器；不做成本计算；采集不得阻塞对话，失败可丢弃；存储与数据流原则由后续 proposal 裁决，不得默认突破 ADR-0029 | 新增模型调用采集、快照存储/查询或管理端查看页时 |
| [0053](pdf-text-extraction) | 课表 PDF 文本提取 | 唯一经 pdfjs-dist 6.5.438 Node legacy 构建提取（`cmaps`/`standard_fonts` 本地资源、viewport 变换归一坐标）；版本精确钉；`serverExternalPackages` + `outputFileTracingIncludes` 追踪资源；接入面唯一 `extractPdfPageTexts` | 换提取库、调整资源追踪、升级 pdfjs-dist 或扩展版式时 |
| [0057](server-cache-aside-write-around) | 服务端缓存 Cache-Aside + Write-Around | 读未命中回源 PG 回填（带 TTL），写只写 PG + 事务提交后删键（幂等）；Redis 只存可重建/可过期数据（ADR-0016）；键含语言维度（ADR-0010）；读写唯一经封装入口禁绕过直写键；范围仅 apps/web 服务层，agent-service 与客户端缓存另立 | 新增缓存数据域、定键命名/TTL 分级或调失效策略时 |
