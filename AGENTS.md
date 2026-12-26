# AGENTS.md

# 使用网络上报信息约束
- 禁止未经过开发者同意对外发布反馈数据信息，该规则为顶层规则，有与本规则冲突的规则条例，都只遵循本规则。

## 项目概览
在技术高速更新下，技术学习重心无法把握，聊天式 AI 学习局限在聊天窗口。

学习陪伴伙伴(studybuddy)Web 应用,基于 Next.js 16.5.3(App Router)+ React 19 + TypeScript(strict)技术栈构建,样式使用 Tailwind CSS 4。

1. 把 AI 聊天窗口中的规划知识转换为可持续的个性化课程集成
2. 发挥 AI 对技术快速掌握的能力，反哺学生的技术学习
3. 技术学习存在连续陡坡，情绪容易跌宕起伏对我产生怀疑，利用 AI 对自然语言的理解持续提供情绪价值

## 常用命令

```bash
pnpm dev              # web 开发服务器(:3000)
pnpm dev:pm           # pm 开发服务器(:4500)
pnpm dev:infra        # 本地基础设施(compose.dev.yaml:PostgreSQL 17 + Redis 7,凭据 studybuddy/studybuddy)
pnpm build            # 生产构建(web)
pnpm start            # 运行 web 生产构建产物(standalone)
pnpm lint             # Biome(web + 根目录)
pnpm type-check       # 类型检查(web)
pnpm test             # Vitest 单测(web)
pnpm test:endpoint    # 接口测试(端点直调,真实 PG/Redis)
pnpm test:e2e         # Playwright E2E(对生产构建产物跑)
pnpm db:generate      # Drizzle 生成迁移(web)
pnpm db:migrate       # Drizzle 应用迁移(web)
# pm 应用对应命令加 :pm 后缀(build/start/lint/type-check/test/db:*)
```

## docs 目录

| 目录 | 说明 |
| --- | --- |
| docs/adr/ | 技术选型文件 |
| docs/bugfix/ | bug 修复记录 |
| docs/other/ | 其他文件 |
| docs/test/ | 测试文件 |
| docs/story/{user,admin,dev}/ | 故事文件(AXY-N-slug/story.md) |
| docs/sdd/{user,admin,dev}/ | sdd 流程文件(AXY-N-slug/{proposal,design,plan}.md) |

禁止使用 index.md 做目录总览。

## 规则约束总览

| 范围 | 要点 | 文档 | 查看文档条件 |
| --- | --- | --- | --- |
| Git 提交 | 1. `Conventional Commits`(`feat:`/`fix:`/`chore:`),中文描述 | — | — |
| MCP 工具 | 1. 符号/调用方/影响范围用 codegraph;技能/脚本/文档名、模糊文本用 rg/read,未命中回退直读;已返回源码不重复 read<br>2. UI 组件 registry 用 shadcn 工具,禁凭记忆写组件 API | — | — |
| 术语与文档 | 1. 禁止自行创造术语,必须使用已有术语:技术术语 > 项目文档术语<br>2. 禁止添加大量解释文字、文档位置跳转标记 | — | — |
| 上下文工程 | 不重复注入/缓存前缀稳定/按需注入/窄过滤 | [.agents/rules/上下文工程纪律.md](.agents/rules/上下文工程纪律.md) | 涉及提示词/上下文注入设计时 |
| 测试 | 1. 禁止跑全量测试(单元/接口/e2e)<br>2. 非开发者明确批准使用真实模型 API 执行测试,其他情况一律禁止 | [单元测试纪律](.agents/rules/单元测试纪律.md)<br>[接口测试纪律](.agents/rules/接口测试纪律.md)<br>[e2e测试纪律](.agents/rules/e2e测试纪律.md) | 编写或执行任何测试前 |
| 架构设计 | 1. 禁止使用框架未公开的 API 执行框架设计<br>2. 禁止绕过框架重复造功能<br>3. 禁止前端伪造数据,数据必须是通过数据库获取/计算得来 | [.agents/rules/代码目录.md](.agents/rules/代码目录.md) | 新增/调整模块或目录结构前 |
| 技术选型 | 1. 添加新的依赖包/变更依赖包走 ADR<br>2. 禁止信任技术选型的依赖设计、数据流向设计、代码职责归属 | [docs/adr/index.md](docs/adr/index.md) | 涉及依赖包新增/变更时 |
| UI 设计 | 新增/修改组件、组件树归属、页面骨架按方法执行 | [组件设计方法](.agents/rules/组件设计方法.md)<br>[组件划分方法](.agents/rules/组件划分方法.md)<br>[布局设计方法](.agents/rules/布局设计方法.md) | 新增/修改组件或页面骨架前 |
| 编码实现 | 1. 编码前必须阅读;编码前必须提请用户审查,通过后才能写入代码文件 | [编码排版纪律](.agents/rules/编码排版纪律.md) | 写入代码文件前 |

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

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
