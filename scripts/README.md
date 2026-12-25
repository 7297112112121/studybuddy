# scripts 契约表

脚本一律黑盒调用(见 `.agents/rules/脚本黑盒纪律.md`),本表是唯一契约入口;脚本按归属分层:应用专属在 `apps/web/scripts/`(REF-4 wrapper:run-vitest/run-stryker/start-standalone/check-test-mocks/db-migrate)与 `apps/pm/scripts/`;CI 专属在 `.github/scripts/`(本机禁调禁读);技能专属在 `.agents/skills/<skill>/scripts/`;skill 脚本与其他脚本目录禁止互相依赖,双用脚本按归属复制多份(不做漂移同步);公共空间(`scripts/`)仅留无归属与需在公共空间执行的 taskview/运维件。技能 references 内的用法行优先于本表。表内未列的脚本按 CI 专属禁调禁读处理。

| 脚本 | 调用方式 | 关键输出 | 归属 |
| --- | --- | --- | --- |
| pre-close-check.sh | `bash .agents/skills/plan_and_implement/scripts/pre-close-check.sh` | 一行结论(format:check→lint→type-check→Stryker 变更域窄口径→kill-set 证书,红项含日志定位) | plan_and_implement 收口硬门 |
| tdd-econ-killset.mjs | `node .agents/skills/plan_and_implement/scripts/tdd-econ-killset.mjs [--report <mutation.json>] [--out <killset.json>] [--baseline <killset.json>]`;CI 副本 `.github/scripts/tdd-econ-killset.mjs` | per-test kill set JSON(含 `unique_kills`);有 baseline 时回退即退出码 1 | plan_and_implement/CI |
| run-vitest.mjs | 经 pnpm scripts:`pnpm test` / `test:watch` / `test:report` / `test:endpoint`(勿直接 npx vitest——盘符大小写分裂全挂) | 测试结果 | 开发/CI |
| run-stryker.mjs | 经 pnpm scripts:`pnpm test:mutation` | 变异测试 | 开发/CI |
| start-standalone.mjs | 经 pnpm scripts:`pnpm start`（Playwright webServer 同经 `npm run start` 调用） | 带入 public 与 .next/static 后启动 standalone `server.js` | 开发/CI |
| check-test-mocks.mjs | 经 `pnpm lint` 链首自动执行 | mock 边界校验 | 开发/CI |
| check-discipline-bindings.mjs | 技能侧 `node .agents/skills/skill_create/scripts/check-discipline-bindings.mjs` / `skill_optimize` 同径;CI 副本 `.github/scripts/check-discipline-bindings.mjs` | 纪律绑定校验 | skill_create/skill_optimize/CI |
| taskview/query.mjs | `node scripts/taskview/query.mjs state\|pending\|ready\|status <TYPE-N>\|trace <TYPE-N> [--json] [--type <TYPE>]` | TaskView 任务只读查询(状态/可准入/轨迹) | 全技能通用 |
| taskview/numbering.mjs | `node scripts/taskview/numbering.mjs next-id <TYPE>` | 结合 TaskView 与冻结基线输出下一个 TYPE-N | 全技能通用 |
| taskview/register.mjs | `node scripts/taskview/register.mjs --task-id <TYPE-N> --slug <slug> [--depends-on <CSV>] [--branch <branch>] [--actor <name>] [--json]` | TaskView 登记 pending 任务、类型标签与依赖图(幂等) | 全技能通用 |
| taskview/transition.mjs | `node scripts/taskview/transition.mjs admit\|exit <TYPE-N> [--commit-sha <sha>] [--evidence <text>] [--actor <name>] [--json]` | TaskView 状态流转 pending→admitted→exited(状态机校验,幂等) | 全技能通用 |
| taskview/self-check.mjs | `node scripts/taskview/self-check.mjs` | TaskView 纯函数自检 | 开发/全技能通用 |
| taskview/core.mjs / client.mjs / service.mjs / config.mjs | 库文件非脚本,禁读 | — | 维护/测试 |
| deploy.sh / build-piston-image.sh | 运维脚本,AI 不主动调用 | — | 开发者 |
| db-migrate.mjs | 容器内迁移执行件(compose migrate 服务),本机禁调 | — | 部署/CI |
| render-test-summary.mjs / render-mutation-summary.mjs | CI 内部渲染(`.github/scripts/`),本机禁调 | PR 测试摘要 | CI |
| classify-changes.mjs | CI 内部调用(`.github/scripts/`;GitHub API 或本地 git diff 取 PR 变更文件,输出 tier/changed_src/changed_feature/agents_changed/pm_changed) | 变更分级与变更列表 | CI |
| gate-verify.mjs | CI 内部调用(`.github/scripts/`;门闸轮询本 run 阶段作业结论) | 必需检查通过/失败 | CI |
| wait-unit-shards.mjs | CI 内部调用(`.github/scripts/`;报告合并作业等待单测分片) | 分片完成结论 | CI |
| start-infra.sh | CI 内部调用(`.github/scripts/`;docker run 懒启动 PG/Redis 并等就绪) | 基础设施就绪 | CI |
| ai-acceptance/cli.py | `agent-service/.venv/Scripts/python.exe .agents/skills/ai_acceptance/scripts/ai-acceptance/cli.py proxy --mode record\|replay\|backfill --scenario <id> --scenario-dir <dir> [--upstream <url>] [--auth <path>] [--operator human\|ai] [--purpose acceptance\|ai-self-test] [--port <port>]`;`bundle --scenario-dir <dir> --out <dir> [--session-file <path>] [--ui-artifacts <dir>]` | 本机 `reports/ai-acceptance/<scenario>/` 录制文件/事件/manifest/bundle;配置或输入错误非 0 退出 + stderr 摘要 | 开发验收工具 |

worktree 技能脚本(new-worktree.sh / remove-worktree.sh / watch-pr.sh)契约见对应技能 references,不在本表重复。

`.agents/skills/worktree-create/scripts/dev-user.sql`:开发/工作树种子账户(海渝 / 123456asd,密码仅存 better-auth scrypt 摘要),由 new-worktree.sh 在迁移后用 `docker exec psql` 幂等执行;勿手工编辑以绕行建树脚本。
