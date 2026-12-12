---
name: worktree-pr
description: 当一个工作树(或主树上的一条分支)的阶段性工作已完成、需要合并回 master 并回收工作树时使用(轻量工程操作技能,不在研发流程单向流内)。触发语如「收掉这个树」「合并这个分支然后删树」「这个分支完工了」。覆盖动作:推送并提交 PR、处理 PR 提交错误、squash merge、清理本地/远程分支、scripts/remove-worktree.sh 回收(树/端口库记录/双库)、工作看板移出(独立小 PR)。分支尚有未完工的流程动作(如 proposal / design 未批准)时不应触发;仅合并不回收树、或仅回收树不合并的半程操作不走本技能。
---

# 工作树收束(worktree-pr)

## 定位

**轻量工程操作技能**:横切于流程之外,任意阶段可触发。负责「工作分支 → 已合并 → 工作树已回收 → 看板已移出 → 干净 master」这一段机械操作。两种收束形态都归它:独立工作树(合并 + 脚本回收)与主树上的分支(仅合并)。质量门禁(TDD 铁律、批准门、CI 绿灯)不归本技能,引用不复述。

**开始时声明**:「我正在使用 worktree-pr 技能收束 `<树名|分支名>`。」

## 硬门禁(HARD-GATE)

1. **工作区不干净不得提 PR**:未提交改动先按 Conventional Commits(中文描述)提交;要丢弃改动必须先经用户确认。
2. **合并方式固定为 squash merge**:保持 master「一 PR 一提交」惯例(提交说明中文 + `(#<PR编号>)` 后缀)。
3. **未确认 PR 已合并不得删任何分支**:删除前必须以 `gh pr view` 确认 state 为 `MERGED`;squash 合并后本地分支对 git 而言「未合并」,删除须用 `-D`——此为预期行为,不是事故。
4. **禁止改写 master 历史**:禁止对 master force push / reset / rebase;工作分支自身 rebase 后仅允许 `git push --force-with-lease`。
5. **看板未移出不算收束完**:PR 合并、树回收之后,必须完成看板移出(独立小 PR)——「完成即移出」。
6. **不盲目重试**:命令报错且不在错误对照表内时,原样呈报用户,不得反复重试。

## 工作流(七步)

| 步骤 | 一句话 | 细则 |
| --- | --- | --- |
| 1 | 前置检查(树内干净、gh 可用、看板行在册) | [references/workflow.md](references/workflow.md) |
| 2 | 推送并提交 PR | 同上 |
| 3 | 处理 PR 提交错误(对照表) | 同上 |
| 4 | squash merge;remove-worktree.sh 回收;删本地分支切回 master | 同上 |
| 5 | 逐项核对删除自检清单 | [references/checklist.md](references/checklist.md) |
| 6 | 看板移出:独立小 PR 删行并合并 | 同 workflow.md |
| 7 | 收尾验证与报告 | — |

## 合理化对照表

| 借口 | 裁决 |
| --- | --- |
| CI 还在跑,先把分支/树删了 | 不行——未确认 `MERGED` 不得删分支(硬门禁 3) |
| `git branch -d` 被拒,以为没合并成功,想改历史 | squash 合并后 `-d` 必拒绝,这是预期;先查 PR 状态再 `-D` |
| 改动很小,直接推 master 不开 PR | 一律走 PR(仓库 GitHub Flow 惯例) |
| 树先删了,PR 以后再说 | 树回收排在合并之后;未合并先删树等于丢工作 |
| 看板移出夹进其他提交里 | 移出走独立小 PR,是裁决,不夹带 |

## 关联技能

- 前置:分支内容已完工(proposal/design 批准或实现收口),触发时机由流程衔接点指认。
- 后置:全部活跃树按 AGENTS.md 纪律 rebase origin/master;继续新故事走 worktree-create。
