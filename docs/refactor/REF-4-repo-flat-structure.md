# REF-4 单仓库扁平化结构重构

## 裁决结论

- 类型:refactor
- 半径:大(触碰 `src/share/**` 与跨业务域结构,目录约定真源同步改写)
- 去向:worktree-create 准入(分支 `refactor/REF-4-repo-flat-structure`,基分支 master;TaskView 登记与建树脚本执行经开发者裁定跳过)
- 产物清单:重构清单 + 基线证据 + 行为等价说明(本文档)

## 动机与目标结构

根目录即主应用、agent-service 嵌入其中,后续 study-buddy-view 与 admin 无法平级加入。目标:根降级为仓库壳,项目分层平级。

```
apps/web/                  # 主 Next.js 应用整体迁入(原根上应用内容)
services/agent-service/    # 原位迁移(git mv)
packages/studybuddyui/     # 原位迁移(git mv)
```

根保留:pnpm-workspace.yaml(通配改 `apps/* services/* packages/*`)、瘦身 root package.json(仅 workspace 编排:ui 脚本、prepare、lint-staged)、部署编排(compose*.yaml/Dockerfile/Caddyfile)、仓库级公共件(scripts 仓库级部分/.github/docs/.agents/.githooks)。

## 重构清单

1. `git mv` 迁移:src/ public/ tests/ e2e/ → apps/web/;agent-service → services/agent-service;studybuddyui → packages/studybuddyui
2. 应用配置随迁 apps/web/:package.json(应用依赖全量)、next.config.ts、drizzle.config.ts、tsconfig.json、components.json、vitest.config.mts、vitest.config.endpoint.mts、playwright.config.ts、stryker.config.json、knip.ts、next-env.d.ts
3. scripts 按归属拆分(开发者裁定):应用侧 wrapper(run-vitest/run-stryker/start-standalone/check-test-mocks/render-test-summary/render-mutation-summary/db-migrate)迁 apps/web/scripts/,仓库级(taskview/ci/ai-acceptance/seeds/deploy.sh/build-piston-image.sh/pre-close-check.sh/check-discipline-bindings.mjs/tdd-econ-killset.mjs/init-memory-db.sql)留根;pnpm scripts 相对路径同步
4. biome.json 留根(覆盖全仓);tsconfig/buildinfo 类本地件不迁
5. 根 package.json 瘦身为 workspace 编排件
6. 配套改写:pnpm-workspace.yaml 通配、Dockerfile COPY 路径、CI 工作流路径引用、AGENTS.md 目录描述、`.agents/rules/代码目录.md` 全景重写、scripts/README.md 契约表
7. 已知风险(开发者知悉):黑盒脚本内部路径假设仅运行时暴露,断裂呈报开发者裁定;等价全量证据由收束段 PR CI 兑现

## 基线证据(2026-12-24,主树 master dd8da4fa)

- type-check ✓(`tmp/check-stack` 预存遗留件移出至仓库外 `_stash/` 后;其裁决权保留开发者)
- lint ✓ 退出码 0,5 条预存 warning
- 单测子集(share+calendar+config)376/376 通过(本地窄验证口径,开发者裁定;全量等价由收束段 CI 兑现)

## 行为等价说明(界定清单,收口逐项对照)

不得变化项:URL 路由与页面渲染、统一接口契约(wire 形状/错误码)、权限效果与会话转换、对外文案逐字、迁移产物与 drizzle migration 逐字节、agent-service HTTP 契约(SSE 帧)、测试断言语义(纯路径适配逐条呈报)。
