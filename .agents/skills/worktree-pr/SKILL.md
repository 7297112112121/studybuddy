---
name: worktree-pr
description: 分支门禁技能(收束侧)——阶段性工作完成、需要合并回基分支(默认 master)并回收工作树时使用,统一收口推送 PR、squash merge、删分支、树回收与 TaskView 准出核对。触发语如「收掉这个树」「合并这个分支然后删树」。仅在主工作树执行;流程未到结束标志(如 feat 的 proposal/design 未批准、验收未完成)时不应触发;半程操作不走本技能。
---

# 工作树收束(worktree-pr)

## 定位

**分支门禁技能(收束侧)**:不属于任何流程,横切于全部研发流程之外,任意阶段可触发,作为全局门禁统一收口分支合并与工作树回收。负责「工作分支 → 已合并(基分支)→ 工作树已回收 → TaskView 已准出 → 收尾干净」这一段机械操作,由门禁前 close-worktree.sh(前置检查/本地预检/推送 PR/等 CI/TaskView 准入登记/停在授权门)与门禁后 merge-worktree.sh(合并/回收/拉齐/TaskView 准出登记/自检报告)两段串联。两种收束形态都归它:独立工作树(合并 + 脚本回收)与主树上的分支(仅合并,手工步骤见步骤 2)。收束前按研发流程纪律映射表核对流程结束标志;质量门禁(TDD 铁律、批准门、CI 绿灯)不归本技能,引用不复述。

**开始时声明**:「我正在使用 worktree-pr 技能收束 `<树名|分支名>`。」

**执行窗口裁决门**:「主树会话」指当前在主树目录执行的会话,不绑定特定协调窗口;收束后任务的落地窗口按判据四问裁决——交互轮次、上下文增量、持续时长、任务性质,短程默认本会话执行并向开发者声明,长程/交互密集提醒开发者开属主窗口。

## 硬门禁(HARD-GATE)

1. **工作区不干净不得提 PR**:未提交改动先按 Conventional Commits(中文描述)提交;要丢弃改动必须先经用户确认。
2. **仅在主树执行,其他树无权收束**:`git rev-parse --git-common-dir` 必须为 `.git`(与脚本一致);squash merge、删分支、回收树一律在主树发起,业务树/docs 树内执行这些动作一律报错退出。「主树会话」= 当前在主树目录执行的会话,不绑定特定协调窗口(执行窗口裁决门见定位节)。
3. **合并方式固定为 squash merge**:保持基分支「一 PR 一提交」惯例(提交说明中文 + `(#<PR编号>)` 后缀)。
4. **未确认 PR 已合并不得删任何分支**:删除前必须以 `gh pr view` 确认 state 为 `MERGED`(merge-worktree.sh 已内置校验);squash 合并后本地分支对 git 而言「未合并」,删除须用 `-D`——此为预期行为,不是事故。
5. **禁止改写 master 历史**:禁止对 master force push / reset / rebase;工作分支自身 rebase 后仅允许 `git push --force-with-lease`。
6. **编号任务未准出不算收束完**:squash merge 后 merge-worktree.sh 调用 `transition.mjs exit` 登记 TaskView exited 并核对状态;脚本登记失败时按报错手动补登记,禁止直接改 TaskView 数据库;dependabot 等无编号分支不登记,照常收束。
7. **不盲目重试**:命令报错且不在错误对照表内时,原样呈报用户,不得反复重试。
8. **交接块落盘门**:交接块未经开发者确认不落盘;开放挂账、晋级教训指针、下一任务入口三节全空时推荐跳过,跳过时收尾报告声明「无交接,未落盘」。
9. **合并授权单独确认**:squash merge 是外发动作,须开发者单独确认后才可执行 merge-worktree.sh,不并入其他确认。

## 工作流(四步)

| 步骤 | 一句话 | 细则 |
| --- | --- | --- |
| 1 | 收束执行:跑 close-worktree.sh `<树名>`,自动前置检查/本地预检/推送 PR/watch-pr 等 CI,绿后停在合并授权门 | [references/steps/step-1.md](references/steps/step-1.md) |
| 2 | 合并授权门:开发者单独确认后执行 merge-worktree.sh `<树名>`,脚本复核 CI 后完成 squash merge→回收树/删远程分支/拉齐基分支→TaskView exited 登记→删除自检清单与收尾报告 | [references/steps/step-2.md](references/steps/step-2.md) |
| 3 | 收尾报告与交接块落盘门:经确认后落盘 `handoff/<TASK-ID>.md` 或声明无交接 | [references/steps/step-3.md](references/steps/step-3.md) |
| 4 | CI 红分派与错误对照表:PR 提交错误处置、收束段 CI 监控与失败日志窄摄取 | [references/steps/step-4.md](references/steps/step-4.md) |

## 合理化对照表

| 借口 | 裁决 |
| --- | --- |
| CI 还在跑,先把分支/树删了 | 不行——未确认 `MERGED` 不得删分支(硬门禁 4) |
| 就在业务树里顺手把 PR 合了,省得切回主树 | 收束动作只在主树执行,其他树无权(硬门禁 2) |
| `git branch -d` 被拒,以为没合并成功,想改历史 | squash 合并后 `-d` 必拒绝,这是预期;先查 PR 状态再 `-D` |
| 改动很小,直接推 master 不开 PR | 一律走 PR(仓库 GitHub Flow 惯例) |
| PR 目标一律 master | PR 目标为建树时基分支(.worktree-ports 第 6 列,docs 树同;无记录行默认 master);基分支非 master 时合入所在工作分支 |
| 树先删了,PR 以后再说 | 树回收排在合并之后;未合并先删树等于丢工作 |
| 直接改 TaskView 数据库补准出 | 状态变更统一走 `scripts/taskview/` 或 MCP 契约脚本,失败按报错修复 |
| 未获授权就手工 gh pr merge | 合并授权须单独确认后执行 merge-worktree.sh,经内置 MERGED 校验 |

## 关联技能

- 前置:分支内容已完工(proposal/design 批准、实现收口及 feat 的 product_acceptance 验收完成),触发时机由流程衔接点指认。
- 后置:全部活跃树按 AGENTS.md 纪律 rebase origin/master;