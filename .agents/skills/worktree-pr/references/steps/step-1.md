# 步骤 1：前置检查

- 独立工作树形态:`git worktree list` 确认树存在;`git -C <树路径> status --short` 干净(不干净走硬门禁 1);
- 主树分支形态(无独立树):主树 `git status --short` 干净、当前分支非 master;
- `gh auth status` 可用;远程为 origin;基分支核对(收束侧 PR 目标):独立树取 .worktree-ports 第 6 列(或树根 HANDOFF.md),主树分支形态经 HANDOFF.md 或开发者确认,缺省 master;
- 重放 ai-state 事件流(`node scripts/ai-state/replay.mjs trace <TYPE-N>`):确认本编号任务在册且当前为 admitted(不在册先按 worktree-create 步骤 3 补登记;dependabot 等无编号分支不进事件流,跳过本项);
- DoD:形态判定完成(独立树 / 主树分支),检查全过。
