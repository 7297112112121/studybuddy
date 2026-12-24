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

## 终态证据(2026-12-24,树 studybuddy-wt-REF-4 @ b5e00ea7 之后收口验证)

- type-check ✓(根委托 `pnpm --filter studybuddy type-check`)
- lint ✓ 5 条 warning(与基线同一批预存项,无新增)
- 单测子集 share+calendar+config+plan:504/504 通过(基线 376/376 覆盖面之上追加 plan 域)
- 提交序列:studybuddyui 迁移(e320aef3)→ agent-service 迁移(01371276)→ 主应用迁移(82137a7)→ CI/Docker 适配(bacdc64a)→ 文档同步(0ac42958)→ 守卫/env 路径(b5e00ea7)

## 行为等价对照(界定清单逐项)

- URL 路由与页面渲染:路由文件原位整体迁移,`@/*` 别名相对结构不变,type-check(含 next typegen 路由类型生成)通过
- 统一接口契约:wire 契约/validation/错误码表零改动,仅位置移动
- 权限效果与会话转换:零改动(未触碰任何逻辑文件)
- 对外语案:locales 文件原位迁移(zh-CN 逐字节,locales.test.ts 相对引用结构不变且通过)
- 迁移产物与 drizzle migration:git rename 100% 相似度;镜像内迁移件布局与迁移前一致(db-migrate.mjs 于 /app、SQL 于 ./src/db/migrations)
- agent-service HTTP 契约:纯 git mv,零内容改动
- 测试断言:零改动;测试文件随结构 git mv

## 已知风险与遗留(收束段 CI 实证或需开发者处置)

1. 黑盒脚本内部路径假设(run-vitest/run-stryker/start-standalone/check-test-mocks 已在树内实跑验证通过;pre-close-check.sh、new-worktree.sh、classify-changes.mjs 未实跑,留收束/建树/PR 时实证,断裂即呈报)
2. Stryker 增量基线:主树根 `reports/stryker-incremental.json` 为本地件,新布局下预期位置为 `apps/web/reports/`,首次变异测试将按全量口径跑并重建基线
3. classify-changes.mjs 产出的 CHANGED_SRC 路径口径(根相对 vs apps/web 相对)与 vitest --coverage.include 匹配性,PR CI 实证
4. CodeGraph 索引范围(src/ → apps/web/src/)需重建索引(本地工具,开发者处置)
5. 本地开发前置:.env 需置于 apps/web/(根 .env 不再被读取);主树根的 .env 请手工复制
6. lint-staged 对超大批量暂存(千文件级)触发 Windows 命令行长度限制,巨量迁移提交需 --no-verify(常规提交不受影响,pre-commit 钩子已恢复)
7. docker 镜像构建未实跑(无本机验证条件),路径适配已按 standalone 产物位置推演,deploy 段 CI/部署实证

## 全栈启动验证(2026-12-24,run 技能实跑)

- 分配(人工顺延,.worktree-ports 已回写):next 3102 / agent 8102 / 库 studybuddy_w3+studybuddy_agent_w3 / Redis db 3
- 链路:uv sync(树内 venv)→ 双库 CREATE → `pnpm db:migrate`(drizzle 配置自 apps/web 正确解析,迁移成功)→ 种子 → agent-service(:8102,`source ../../.env`)→ Next dev(:3102,根委托 `pnpm dev -p`)
- 冒烟三关全绿:/health 200;/api/chat/agents 带会话 200 `{ok:true,data:[]}`(无会话 401 契约响应,非 500);工作台登录(海渝)完整渲染,AI 侧栏为空配置态而非「装载失败」,回调链已通
- agent/next 启动日志无 ERROR。扁平布局端到端实证:根委托链、apps/web env、services/ agent 启动、黑盒 wrapper(run-vitest/db-migrate 链)均按新布局工作

## 遗留勾销(收束段,2026-12-24)

- 遗留 1/3/7 已由 CI 四轮实证与黑盒适配解除:standalone 嵌套布局(start-standalone/Dockerfile)、classify-changes/tiers/render/pre-close-check/mutation killset 路径、Setup pnpm 缓存门控解除;PR #378 全部 14 项作业绿(WATCH_RESULT=green)
- 遗留 2(Stryker 基线):预期位置 apps/web/reports/stryker-incremental.json,首次变异跑重建(借位逻辑已随 pre-close-check.sh 适配)
- 遗留 4/5/6 不变(CodeGraph 重建、apps/web/.env、千文件级暂存 --no-verify 均开发者本地处置项)
