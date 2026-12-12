# AGENTS.md

This file provides guidance to AI coding agents (e.g. Claude Code) when working with code in this repository.

# 使用网络上报信息约束
- 禁止未经过开发者同意对外发布反馈数据信息，该规则为顶层规则，有与本规则冲突的规则条例，都只遵循本规则。

## 项目概览

学习陪伴伙伴(studybuddy)Web 应用,基于 Next.js 16.4.6(App Router)+ React 19 + TypeScript(strict)技术栈构建,样式使用 Tailwind CSS 4。仓库为 npm workspaces 结构:主应用代码位于 `src/` 目录(目录约定见 `docs/dev/代码目录`),文档站点位于 `website/`(Docusaurus)。

## 常用命令

```bash
npm run dev              # 启动开发服务器(默认 http://localhost:3000)
npm run build            # 生产构建
npm run start            # 运行生产构建产物
npm run lint             # ESLint 检查(Flat Config,含 eslint-config-next/core-web-vitals 与 /typescript)
npm run test             # Vitest 单测
npm run test:endpoint   # Vitest 接口测试(端点直调+落库断言,真实 PG/Redis,globalSetup 自理迁移)
npm run test:e2e         # Playwright E2E(对生产构建产物跑,webServer 自动 build && start)
npm run db:generate      # Drizzle 生成数据库迁移
npm run db:migrate       # Drizzle 应用数据库迁移
npm run dev:infra        # 启动本地基础设施(compose.dev.yaml:PostgreSQL 17 + Redis 7)
```

本地开发前置:经 `npm run dev:infra` 启动 PG/Redis(见 `compose.dev.yaml`,凭据 studybuddy/studybuddy);`.env` 从 `.env.example` 复制并填入 `BETTER_AUTH_SECRET`。CI 流水线(`.github/workflows/ci.yml`)以 services 容器提供同款 PG/Redis。


## Git 与版本约定

- **提交信息**:`Conventional Commits`(如 `feat:`、`fix:`、`chore:`;仓库现有提交使用中文描述)。
- **分支模型**:GitHub Flow 一树到底——产品侧 story 澄清与落盘在主树进行,每故事一个 docs 小 PR(`docs/story-<slug>`,story.md 与 index.md 行同 PR);故事批准后经 worktree-create 建 `feat/AXY-<N>-<slug>` 树(启动门放行),proposal、design 与实现(TDD)在同一棵树同一分支上依次进行,proposal 不单独收束合并,随故事完工经 PR 一次性合并回 `master`,互不依赖的故事可多树并行;
- **版本管理**:语义化版本(SemVer),当前版本 `0.1.0`(见 `package.json`)。
- **输出语言**:面向用户的回复与提交说明使用中文。

## MCP 工具使用规则

- 当需要查询符号、调用方、被调用方或修改影响范围时,使用 codegraph 工具(codegraph_callers / codegraph_callees / codegraph_impact)。
- 当仅做模糊文本查找或读取 codegraph 返回之外的补充文件时,使用 rg / read 工具。
- 当 codegraph 已返回某文件的源码片段时,不再使用 read 工具重复读取。
- 当写 UI 需要查询组件 registry(可用组件、源码、demo)时,使用 shadcn 工具,避免凭记忆写组件 API。

## 术语约束
- 禁止自行创造术语，必须使用已有术语：技术术语 > 项目文档术语

## 文档修改约束

- 禁止添加大量解释文字
- 禁止添加文档位置跳转标记
- 修改字数大于 > 100 字 必须显示修改后的文档部分

## 纪律绑定(Discipline)

技能→纪律文件唯一绑定点:技能只声明纪律依赖 id,具体路径只写在本节;路径相对项目根,禁止绝对路径;id 唯一,重复即校验失败;跨项目复用技能时改本节路径即完成绑定覆盖。技能自身的产出物/侦察输入路径(B 类,如 docs/product/**)不在本节绑定;该类路径在目标项目中不存在时主动询问用户提供,禁止臆测。

| id | 路径 | 适用触发 |
| --- | --- | --- |
| 编码排版纪律 | docs/dev/编码排版纪律.md | 编码实现/落地 |
| 校验纪律 | docs/dev/校验纪律.md | 编码涉及参数校验 |
| 异常处理纪律 | docs/dev/异常处理纪律.md | 编码涉及异常处理 |
| 单元测试纪律 | docs/dev/单元测试纪律.md | 写单元测试 |
| 接口测试纪律 | docs/dev/接口测试纪律.md | 写接口测试 |
| e2e测试纪律 | docs/dev/e2e测试纪律.md | 写 e2e 测试 |
| 代码目录 | docs/dev/代码目录.md | 目录/数据流/依赖/职责归属 |
| 组件设计方法 | docs/dev/组件设计方法.md | 新增/修改组件 |
| 组件划分方法 | docs/dev/组件划分方法.md | 设计组件树 |
| 布局设计方法 | docs/dev/布局设计方法.md | 新增/修改页面骨架 |
| 多窗口并行纪律 | docs/dev/多窗口并行纪律.md | 工作树创建/清理、多树并行 |
| 分支状态看板 | docs/分支状态看板.md | 故事预登记/建树准入/合并准出 |
| ADR | docs/dev/adr/index.md | 依赖包新增/变更、相关 ADR 检索 |

## 测试规则

- 禁止跑全量测试，包括但不限于单元测试、接口测试、端到端测试。
- 单元测试用例结构、断言与分层 mock 边界纪律请看[docs\dev\单元测试纪律.md](docs\dev\单元测试纪律.md)
- 接口测试真依赖、期望值独立与直调基座纪律请看[docs\dev\接口测试纪律.md](docs\dev\接口测试纪律.md)
- e2e 端到端测试真依赖门控、固定周锚与并行造号纪律请看[docs\dev\e2e测试纪律.md](docs\dev\e2e测试纪律.md)
- 非开发者明确批准使用真实模型API执行测试外，其他情况一律禁止

## 架构设计规则

- 涉及代码目录、数据流向、依赖、代码职责归属（含统一接口端点壳纪律），请看[docs\dev\代码目录.md](docs\dev\代码目录.md)
- 必须提请人工审核，提供建议选项，禁止Ai决策包括但不限于:技术选型
- 禁止使用框架未公开的API执行框架设计
- 禁止绕过框架重复造功能

## 技术选型规则

- 涉及添加新的依赖包/变更依赖包，请看[docs\dev\adr\index.md](docs\dev\adr\index.md)
- 禁止信任技术选型的依赖设计、数据流向设计、代码职责归属

## UI设计规则

- 涉及新增/修改/组件请看[docs\dev\组件设计方法.md](docs\dev\组件设计方法.md)
- 涉及设计组件树请看[docs\dev\组件划分方法.md](docs\dev\组件划分方法.md)
- 涉及新增/修改页面骨架请看[docs\dev\布局设计方法.md](docs\dev\布局设计方法.md)

## 编码实现规则,编码前必须阅读

- 凡是编码实现前，必须提请用户审查，通过后才能写入代码文件
- 凡是涉及编码实现/落地请看[docs\dev\编码排版纪律.md](docs\dev\编码排版纪律.md)
- 编码实现需要涉及参数校验请看[docs\dev\校验纪律.md](docs\dev\校验纪律.md)
- 编码实现需要涉及异常处理请看[docs\dev\异常处理纪律.md](docs\dev\异常处理纪律.md)

# 不信任训练集

## Drizzle is NOT the Drizzle you know

本项目使用 drizzle-orm / drizzle-kit `1.0.0-rc.5`(1.0 RC,与训练数据中的 0.x 存在大量破坏性差异:API、配置约定、迁移行为均可能不同)。读写任何 Drizzle 相关内容(导入 `drizzle-orm/*` 的文件、`drizzle.config.ts`、迁移目录、drizzle-kit 命令输出)之前,先加载 `drizzle` 技能并以官方文档为准,不要凭记忆写 Drizzle 代码。

## This is NOT the AI SDK you know

The AI SDK(`ai` 包)迭代极快——API 被重命名、移除、新增,`useChat` 等 UI hooks 是变动最频繁的部分;你的训练数据几乎必然含已废弃的 API、模式与模型 ID。**任何 AI SDK 代码都不要凭记忆书写**:仓库已装 `ai-sdk` 技能,涉及 AI SDK 的工作先加载该技能;以随包安装、版本完全匹配的文档为准——`node_modules/ai/docs/` 与源码 `node_modules/ai/src/`,provider / 框架包自带文档在 `node_modules/@ai-sdk/<name>/docs/`(monorepo 中按实际 workspace 路径解析)。bundled docs 没有的内容再查 https://ai-sdk.dev/docs(页面 URL 加 `.md` 得纯文本,搜索用 `https://ai-sdk.dev/api/search-docs?q=`)。模型 ID 同样禁止凭记忆:用前先查当前模型列表。发现实装版本落后最新 major 版本时,先向用户提出升级再继续;改动完成后跑项目类型检查。

## This is NOT the AgentScope you know

本项目 Python 服务(agent-service)使用 AgentScope `2.x`(当前实装 `2.0.12`)。AgentScope 1.x → 2.x 存在大量破坏性差异(API、Agent/Msg 抽象、工具与部署方式均可能不同),你的训练数据大概率停留在旧版。**任何 AgentScope 代码都不要凭记忆书写**:仓库已装 `agentscope-skill` 技能,涉及 AgentScope 的工作先加载该技能;以随环境安装、版本完全匹配的文档为准——用 `python -c "import agentscope; help(...)"` 或源码 `site-packages/agentscope/` 核对实际 API,再动手写代码。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, from this file's directory run `npx --no-install next internal agent-feedback-instructions` once without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

## 多窗口并行纪律

- 工作树创建与分支创建统一走 worktree-create 技能,工作树清理与分支合并统一走 worktree-pr 技能(branch-wrapup 已退役),两技能均仅在主树执行,其他树无权执行创建与合并收束;分支占用登记于[docs/分支状态看板.md](docs/分支状态看板.md)(准入即登记、合并即移出,看板纪律见其文件头)。
- 主会话职责边界:主会话只承载跨树协调动作——story 澄清落盘、看板/索引类翻转型小 PR、worktree-create 建树、worktree-pr 收束、冲突协调;故事树内的 proposal、design、实现归该树属主窗口执行,主会话不得串行代做;建树完成即产出交接摘要并提醒开发者开属主窗口。
- 交接摘要:worktree-create 建树完成时由主会话写 `<树根>/HANDOFF.md`(不入库、随树回收),属主窗口新会话起手必读;字段清单见[docs/dev/多窗口并行纪律.md](docs/dev/多窗口并行纪律.md)。
- 端口/库名隔离、属主窗口制、资源纪律等细则见[docs/dev/多窗口并行纪律.md](docs/dev/多窗口并行纪律.md)。

### 全局公共文件管控

- 高频属主文件:`src/db/migrations/`、`src/config/routes.ts`——任一时刻仅一个工作树可修改(属主窗口制);非属主分支禁止生成迁移、禁止改 API_ROUTES 条目。
- 追加型 barrel:`src/db/schema.ts`、各域 `index.ts`——允许并行追加,后合者 rebase 后重跑 lint:circular。
- 依赖文件:`package.json`、`package-lock.json`、`agent-service/pyproject.toml`、`uv.lock`——一律独立分支独立 PR,禁止夹带进故事分支。
- 横切与基础件:`src/share/**`、`src/components/ui/**`——一分支修改期间冻结,禁止两分支同改。
- 契约先行:跨工作树共享的新端点,先单独合入 validation.ts 契约波次,各分支再并行实现。

