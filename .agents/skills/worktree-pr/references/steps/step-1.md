# 步骤 1:收束执行(close-worktree.sh)

主树执行:

```bash
bash .agents/skills/worktree-pr/scripts/close-worktree.sh <树名>
# 可选:--pr-title <标题> --pr-body <正文> --base <基分支>
```

脚本自动完成(前置检查 → 本地预检 → PR → 等 CI,不含合并/回收):
- 前置检查:树存在、树内干净、gh auth 可用、基分支回读(`.worktree-ports` 第 6 列;docs 树记录行同;无记录行默认 master)、TaskView 任务在册且未 exited(无编号分支跳过);
- 本地预检:调 `pre-pr-check.sh --base <基分支>` 按 diff 分类触发(biome 格式 / routes.ts 双锁定测试 / tsc / Stryker 预跑 / 覆盖率分母清单 / pnpm build / 判绿口径),任一失败即中止;
- 推送分支并复用既有 PR 或创建 PR(`--base` 取基分支;标题默认取最新提交 subject,正文默认含改动范围+测试情况);
- 调 `watch-pr.sh <PR号>` 等 CI 收口,红则输出失败日志窄摄取摘要并中止(按步骤 4 错误对照表处置;CI 红绿以末行 `WATCH_RESULT=green|red` 为准);
- CI 全绿后调用 `transition.mjs admit` 登记 TaskView `admitted`(pending 时),再停在**合并授权门**,输出 `CLOSE_RESULT=awaiting_merge_authorization`。

本地预检可单独调用(推送前):

```bash
bash .agents/skills/worktree-pr/scripts/pre-pr-check.sh [--base <基分支>] [--skip-mutation]
```

DoD:输出 `CLOSE_RESULT=awaiting_merge_authorization`,进入步骤 2。
