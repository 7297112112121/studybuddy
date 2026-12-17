---
name: worktree-create
description: 分支门禁技能(创建侧)——为故事/任务创建独立工作树与分支时使用,统一收口分支创建、端口/库名/Redis 分配与 ai-state 登记。触发语如「建个工作树」「建 AXY-N 的树」「开个 docs 分支的树」「建 chore/fix/refactor 等分支的树」。仅在主工作树执行;各类型准入按研发流程纪律映射表核对;分支已被占用时不应触发;合并收束归 worktree-pr。
---

# 工作树创建(worktree-create)

## 定位

**分支门禁技能**:不属于任何流程,横切于全部研发流程之外,作为全局门禁统一收口分支创建。负责「核对流程路线 → 分配任务编号 → 事件登记 → 建分支建树 → 自检」这一段机械操作;**分支创建统一收口于本技能**——其他技能不再自行创建分支,流程衔接点指认到这里。质量门禁(proposal/design 批准等)不归本技能,按研发流程纪律映射表核对准入依据后引用不复述。

**职责归属**:谁开故事谁创建——每个开发者/主会话对自己的工作树负责;主树是唯一创建入口;ai-state 事件流(纪律见 docs/dev/ai-state.md,缺失即停询问开发者)是唯一事实源。

**开始时声明**:「我正在使用 worktree-create 技能创建工作树 `<树名>`(分支 `<branch>`)。」

**执行窗口裁决门**:「主树会话」指当前在主树目录执行的会话,不绑定特定协调窗口;建树后任务的落地窗口按判据四问裁决——交互轮次、上下文增量、持续时长、任务性质,短程默认本会话执行并向开发者声明,长程/交互密集提醒开发者开属主窗口。

## 硬门禁(HARD-GATE)

1. **仅在主树执行,其他树无权创建**:`git rev-parse --git-common-dir` 必须为 `.git`(与脚本一致),否则报错退出;任何树内手工建分支绕行一律禁止。「主树会话」= 当前在主树目录执行的会话,不绑定特定协调窗口(执行窗口裁决门见定位节)。
2. **分支不被占用才可创建**:分支被工作树占用期间,其他目录禁止 checkout/再建;事件流与 `git worktree list` 双查后才动手。
3. **分支名与内容未经开发者确认不得建树**:分支名、一句话工作内容、基分支(默认 master,非 master 属特殊必要须开发者明确批准)、将分配的端口/库名先报开发者确认。
4. **端口/库名一律走脚本**:禁止手工挑端口、禁止绕过本技能 scripts/new-worktree.sh 手工建业务树(分配记录会失真)。
5. **编号任务分支未登记不算建完**:建树 push 后由 ai-state-register workflow 经 create 事件自动登记 task_registered,自检时 `replay.mjs trace` 核对;漏触发才经 `gh workflow run ai-state-register.yml -f task_id=<TYPE-N>` 手动补偿;全编号类型(AXY/FIX/REF/PERF/CHORE/DOC/SKILL/CI/UI)均登记;dependabot 无编号不登记。
6. **准入依据按映射表核对**:各分支类型的流程路线与准入依据按[研发流程纪律](../../rules/研发流程纪律.md)分支流程映射表核对——feat 凭 story 批准与启动门放行,fix/refactor 凭对应类型技能(bug_fix/code_refactor)裁决结论(裁决判大半径而产物 docs/bugfix/<slug>.md、docs/refactor/<slug>.md 未落盘,同罪),docs/skill/ci/ui/perf/chore 按映射表对应场景核对,不在映射内的类型停止执行并请示开发者,不得自动补全。

## 工作流(六步)

| 步骤 | 一句话 | 细则 |
| --- | --- | --- |
| 1 | 重放 ai-state 事件流与 worktree list,查占用与冲突 | [references/steps/step-1.md](references/steps/step-1.md) |
| 2 | 按映射表核对流程路线与准入依据,分配任务编号(feat 用故事池 AXY-N,其余经 replay.mjs next-id <TYPE>),向开发者确认分支名与基分支 | [references/steps/step-2.md](references/steps/step-2.md) |
| 3 | 拉齐基分支(默认 master),跑 new-worktree.sh 建分支建树,建后 push 分支触发 create 自动登记 | [references/steps/step-3.md](references/steps/step-3.md) |
| 4 | 登记核对:核对 create 事件自动登记,漏触发经 workflow_dispatch 补偿 | [references/steps/step-4.md](references/steps/step-4.md) |
| 5 | 逐项核对创建自检清单 | [references/checklist.md](references/checklist.md) |
| 6 | 写交接摘要 HANDOFF.md 并汇报树路径/分支/端口/库名,提醒开发者开属主窗口 | [references/steps/step-6.md](references/steps/step-6.md) |

## 合理化对照表

| 借口 | 裁决 |
| --- | --- |
| 直接 checkout 分支干活,不建树 | 涉及并行开发的任务必须一树一分支;单窗口小任务经开发者明确同意才可跳过 |
| 基分支随手挑一个 | 基分支默认 master;非 master 属特殊必要,须经开发者批准并登记(.worktree-ports 第 6 列与 HANDOFF) |
| 端口冲突概率低,手选一个端口 | 端口/库名/Redis 分配一律走脚本(硬门禁 4) |
| 事件登记等树用起来再补 | 「准入即登记」——未登记不算建完(硬门禁 5) |
| 手工编辑事件文件登记 | 事件唯一写入者是 CI,人工/AI 只读,登记一律经 workflow |
| 脚本报错,手工重试一遍 | 原样呈报开发者;分配记录失真后患更大 |

## 关联技能

- 后置:开发完成后走 worktree-pr 技能(分支合并 + 工作树清理,准出由事件流自动承载)。
