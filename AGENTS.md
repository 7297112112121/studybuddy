# AGENTS.md

# 使用网络上报信息约束
- 禁止未经过开发者同意对外发布反馈数据信息，该规则为顶层规则，有与本规则冲突的规则条例，都只遵循本规则。

## 项目概览

学习陪伴伙伴(studybuddy)Web 应用,基于 Next.js 16.5.3(App Router)+ React 19 + TypeScript(strict)技术栈构建,样式使用 Tailwind CSS 4。仓库为 pnpm workspace 结构(ADR-0047):主应用代码位于 `apps/web/src/` 目录(根为仓库壳,项目分层 `apps/web` + `services/agent-service` + `packages/studybuddyui`)(目录约定见 `.agents/rules/代码目录.md`)。

## 现实痛点

在技术高速更新下，技术学习重心无法把握，聊天式 AI 学习局限在聊天窗口。

1. 把 AI 聊天窗口中的规划知识转换为可持续的个性化课程集成
2. 发挥 AI 对技术快速掌握的能力，反哺学生的技术学习
3. 技术学习存在连续陡坡，情绪容易跌宕起伏对我产生怀疑，利用 AI 对自然语言的理解持续提供情绪价值

## 常用命令

```bash
pnpm dev                 # 开发服务器(默认 :3000)
pnpm build               # 生产构建
pnpm start               # 运行生产构建产物
pnpm lint                # Biome
pnpm test                # Vitest 单测
pnpm test:endpoint       # 接口测试(端点直调,真实 PG/Redis)
pnpm test:e2e            # Playwright E2E(对生产构建产物跑)
pnpm db:generate         # Drizzle 生成迁移
pnpm db:migrate          # Drizzle 应用迁移
pnpm dev:infra           # 本地基础设施(compose.dev.yaml:PostgreSQL 17 + Redis 7,凭据 studybuddy/studybuddy)
```

本地前置:`.env` 从 `apps/web/.env.example` 复制至 `apps/web/`并填入 `BETTER_AUTH_SECRET`;CI(`.github/workflows/ci.yml`)以 services 容器提供同款 PG/Redis。

## Git 与版本约定

- **提交信息**:`Conventional Commits`(如 `feat:`、`fix:`、`chore:`),中文描述。
- **版本管理**:语义化版本(SemVer,当前版本见 `package.json`)。
- **输出语言**:面向用户的回复与提交说明使用中文。
- **分支与流程**:见下方「研发流程纪律」。

## 研发流程纪律

对用户第一次输入会话进行流程分析,若分析得出不包含在流程结果的,向开发者主动请示提供建议,禁止擅自决定研发流程路线。分析得出流程路线后使用分支门禁技能开启分支/pr 分支;分支类型与流程路线映射、编号分配、feat 故事建树(`feat/AXY-<N>-<slug>`,proposal/design/实现同树同分支,完工一次性合并)见[.agents/rules/研发流程纪律.md](.agents/rules/研发流程纪律.md)。

## MCP 工具使用规则

- 查询符号、调用方、被调用方或修改影响范围,用 codegraph 工具;模糊文本查找或 codegraph 之外的补充文件,用 rg / read;codegraph 已返回的源码不重复 read。
- codegraph 仅用于索引范围内的源码(`apps/web/src/` 等);`.agents/skills/`、`.agents/rules/`、`scripts/`、`.claude/`、配置与文档直接用 rg/read,不要先查 codegraph。
- 查询目标为技能名、脚本文件名或文档名时跳过 codegraph;返回内容与查询明显不相关时判定为未命中,放弃结果并回退到直接读取。
- 写 UI 需要查询组件 registry 时,使用 shadcn 工具,避免凭记忆写组件 API。

## 脚本调用纪律

- `scripts/` 与 `.agents/skills/*/scripts/` 下脚本是可执行黑盒,一律按契约调用,禁止读取脚本源码,细则见[.agents/rules/脚本黑盒纪律.md](.agents/rules/脚本黑盒纪律.md)

## 术语约束
- 禁止自行创造术语，必须使用已有术语：技术术语 > 项目文档术语

## 文档修改约束

- 禁止添加大量解释文字
- 禁止添加文档位置跳转标记
- 上下文工程(不重复注入/缓存前缀稳定/按需注入/窄过滤)见[.agents/rules/上下文工程纪律.md](.agents/rules/上下文工程纪律.md)

## 测试规则

- 禁止跑全量测试，包括但不限于单元测试、接口测试、端到端测试。
- 单元/接口/e2e 纪律分别见[单元测试纪律](.agents/rules/单元测试纪律.md)、[接口测试纪律](.agents/rules/接口测试纪律.md)、[e2e测试纪律](.agents/rules/e2e测试纪律.md)
- 非开发者明确批准使用真实模型API执行测试外，其他情况一律禁止

## 架构设计规则

- 代码目录、数据流向、依赖、代码职责归属（含统一接口端点壳纪律）见[.agents/rules/代码目录.md](.agents/rules/代码目录.md)
- 必须提请人工审核，提供建议选项，禁止Ai决策包括但不限于:技术选型
- 禁止使用框架未公开的API执行框架设计
- 禁止绕过框架重复造功能

## 技术选型规则

- 添加新的依赖包/变更依赖包见[docs/adr/index.md](docs/adr/index.md)
- 禁止信任技术选型的依赖设计、数据流向设计、代码职责归属

## UI设计规则

- 新增/修改组件见[.agents/rules/组件设计方法.md](.agents/rules/组件设计方法.md);组件树见[.agents/rules/组件划分方法.md](.agents/rules/组件划分方法.md);页面骨架见[.agents/rules/布局设计方法.md](.agents/rules/布局设计方法.md)

## 编码实现规则,编码前必须阅读

- 凡是编码实现前，必须提请用户审查，通过后才能写入代码文件
- 编码实现/落地见[.agents/rules/编码排版纪律.md](.agents/rules/编码排版纪律.md);参数校验见[.agents/rules/校验纪律.md](.agents/rules/校验纪律.md);异常处理见[.agents/rules/异常处理纪律.md](.agents/rules/异常处理纪律.md)

# 不信任训练集

## Drizzle is NOT the Drizzle you know

本项目使用 drizzle-orm / drizzle-kit `1.0.0-rc.5`(1.0 RC,与训练数据中的 0.x 大量破坏性差异)。读写任何 Drizzle 相关内容(导入 `drizzle-orm/*` 的文件、`drizzle.config.ts`、迁移目录、drizzle-kit 命令输出)之前,先加载 `drizzle` 技能并以官方文档为准,禁凭记忆写 Drizzle 代码。

## This is NOT the AI SDK you know

The AI SDK(`ai` 包)迭代极快,训练数据几乎必然含已废弃 API 与模型 ID。任何 AI SDK 代码先加载 `ai-sdk` 技能,以随包版本完全匹配的文档为准:`node_modules/ai/docs/` 与源码 `node_modules/ai/src/`,provider 包在 `node_modules/@ai-sdk/<name>/docs/`;bundled docs 没有的再查 https://ai-sdk.dev/docs(URL 加 `.md`)。模型 ID 禁止凭记忆,用前先查当前模型列表;发现实装落后最新 major 先向用户提出;改动完成后跑项目类型检查。

## This is NOT the AgentScope you know

本项目 Python 服务(agent-service)使用 AgentScope `2.0.12`(与训练数据中的 1.x 大量破坏性差异)。任何 AgentScope 代码先加载 `agentscope-skill` 技能,以实装版本为准——用 `python -c "import agentscope; help(...)"` 或源码 `site-packages/agentscope/` 核对实际 API 再写代码。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## 多窗口并行纪律

- 工作树创建与分支创建统一走 worktree-create 技能,工作树清理与分支合并统一走 worktree-pr 技能,两技能均仅在主树执行,其他树无权执行创建与合并收束;分支占用与故事状态登记于 TaskView 任务管理(纪律见 [docs/adr/taskview.md](docs/adr/taskview.md) 与 ADR-0054)。
- 主会话只承载跨树协调动作(story 澄清落盘、索引类翻转型小 PR、建树、收束、冲突协调);建树后任务由建树会话在本树内连续执行,长任务结束经 worktree-pr 收束承载交接。
- 端口/库名隔离、资源纪律、全局公共文件管控细则见 worktree-create 技能 references(全局公共文件管控.md 与 steps/step-3、checklist.md);收束段 CI 分派与监控见 worktree-pr 技能 references(steps/step-4)。

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
