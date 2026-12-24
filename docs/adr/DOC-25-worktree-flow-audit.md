---
title: worktree 流程步骤可删减与脚本化分析
---

# worktree 流程步骤可删减与脚本化分析

实测范围：docs/DOC-25 建树到合并收束全流程（worktree-create 五步 + worktree-pr 七步）。

## 可交由脚本（机械操作）

| 归属 | 现步骤 | 内容 | 脚本落点 |
| --- | --- | --- | --- |
| create step-1 | 占用/重名检查 | `git worktree list` 与事件流双查、分支占用核对 | new-worktree.sh 前置检查 |
| create step-2 | 编号分配 | `replay.mjs next-id <TYPE>` | new-worktree.sh 入参免手查 |
| create step-3 | 基分支拉齐 | `git pull --ff-only` / fetch | new-worktree.sh 前置 |
| create step-3/4 | 推送与登记核对 | `git push -u` 后轮询 `replay.mjs trace` 等 task_registered | new-worktree.sh 尾部（授权后执行） |
| create step-5 | 自检清单机械项 | 主树判定、.env 五项、.worktree-ports 一致、pnpm install | new-worktree.sh 自检输出 |
| pr step-1 | 前置检查 | 树存在、status 干净、gh auth、基分支回读、trace admitted | 收束脚本前置检查 |
| pr step-2 | 本地预检 | prettier、tsc、锁定测试、stryker、覆盖率分母、pnpm build | pre-pr 检查脚本按 diff 分类执行 |
| pr step-4 | 合并后动作链 | watch-pr.sh 等 CI → squash merge → MERGED 确认 → remove-worktree.sh → 删分支/拉齐基分支 | 收束脚本串联（合并授权单独确认） |
| pr step-5/6/7 | 删除自检/准出核对/收尾报告 | worktree list、.worktree-ports、branch、双库、trace exited、git log -1、ready 汇总 | remove-worktree.sh 尾部校验与收尾报告输出 |

## 不可删减（人工门禁/认知判断）

- 流程路线与准入依据核对（映射表判断）
- 开发者确认分支名、基分支、工作内容、负责人
- squash merge 授权确认（外发动作）
- CI 红分派、根因判断与代码修复
- 交接块落盘门询问
- 资源纪律传达

## 实测坑

- 主树在 master 时 `git fetch origin master:master` 被拒，须用 `git pull --ff-only`；本环境 pull 输出 "Cannot fast-forward to multiple branches" 但实际已快进，须以 HEAD 比对判定
- 会话内 `cd` 每次重置，树内操作须 `git -C <树路径>` 或单条 `cd ... && ...`