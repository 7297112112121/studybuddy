# scripts 契约表

脚本一律黑盒调用(见 `.agents/rules/脚本黑盒纪律.md`),本表是唯一契约入口;技能 references 内的用法行优先于本表。表内未列的脚本按 CI 专属禁调禁读处理。

| 脚本 | 调用方式 | 关键输出 | 归属 |
| --- | --- | --- | --- |
| pre-close-check.sh | `bash scripts/pre-close-check.sh` | 一行结论(format:check→lint→type-check→Stryker 增量,红项含日志定位) | plan_and_implement 收口硬门 |
| run-vitest.mjs | 经 npm scripts:`npm run test` / `test:watch` / `test:report` / `test:endpoint`(勿直接 npx vitest——盘符大小写分裂全挂) | 测试结果 | 开发/CI |
| run-stryker.mjs | `npm run test:mutation` | 变异测试 | 开发/CI |
| check-test-mocks.mjs | 经 `npm run lint` 链首自动执行 | mock 边界校验 | 开发/CI |
| check-discipline-bindings.mjs | `node scripts/check-discipline-bindings.mjs` | 纪律绑定校验 | skill_create/skill_optimize/CI |
| ai-state/replay.mjs | `node scripts/ai-state/replay.mjs state\|pending\|ready\|trace <task_id>\|next-id <TYPE> [--json] [--type <TYPE>]` | 事件流只读重放 | 全技能通用 |
| deploy.sh / build-piston-image.sh | 运维脚本,AI 不主动调用 | — | 开发者 |
| db-migrate.mjs | 容器内迁移执行件(compose migrate 服务),本机禁调 | — | 部署/CI |
| render-test-summary.mjs / render-mutation-summary.mjs | CI 内部渲染,本机禁调 | PR 测试摘要 | CI |
| ai-state/append-event.mjs | CI 专属禁调禁读(事件唯一写入者) | — | CI |
| ai-state/init-orphan-branch.sh | CI 专属禁调禁读 | — | CI |
| ai-state/self-check.mjs | CI 专属禁调禁读 | — | CI |
| ai-state/core.mjs | 库文件非脚本,CI/测试 import,禁读 | — | CI/测试 |

worktree 技能脚本(new-worktree.sh / remove-worktree.sh / watch-pr.sh)契约见对应技能 references,不在本表重复。
