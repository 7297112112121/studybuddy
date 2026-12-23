---
name: worktree-create
description: 分支门禁技能(创建侧)——为故事/任务创建独立工作树与分支时使用,统一收口分支创建、端口/库名/Redis 分配与 TaskView 登记。触发语如「建个工作树」「建 AXY-N 的树」「开个 docs 分支的树」「建 chore/fix/refactor 等分支的树」。仅在主工作树执行;各类型准入按研发流程纪律映射表核对;分支已被占用时不应触发;合并收束归 worktree-pr。
---

# 工作树创建(worktree-create)

## 定位

**分支门禁技能**:不属于任何流程,横切于全部研发流程之外,作为全局门禁统一收口分支创建。负责「准入核对与开发者确认 → 一条脚本(前置占用双查/取号/基分支拉齐/建树/端口库分配/依赖安装/推送登记/自检)」;**分支创建统一收口于本技能**——其他技能不再自行创建分支,流程衔接点指认到这里。质量门禁(proposal/design 批准等)不归本技能,按研发流程纪律映射表核对准入依据后引用不复述。

**职责归属**:谁开故事谁创建——每个开发者/主会话对自己的工作树负责;主树是唯一创建入口;TaskView 任务管理(纪律见 docs/dev/taskview.md,配置或连接缺失即停询问开发者)是唯一事实源。

**开始时声明**:「我正在使用 worktree-create 技能创建工作树 `<树名>`(分支 `<branch>`)。」

**执行窗口裁决门**:「主树会话」指当前在主树目录执行的会话,不绑定特定协调窗口;建树后任务默认由建树会话在本树内连续执行,长任务结束经 worktree-pr 收束承载交接;移交其他会话须开发者明确要求。

## 硬门禁(HARD-GATE)

1. **仅在主树执行,其他树无权创建**:`git rev-parse --git-common-dir` 必须为 `.git`(与脚本一致),否则报错退出;任何树内手工建分支绕行一律禁止。「主树会话」= 当前在主树目录执行的会话,不绑定特定协调窗口(执行窗口裁决门见定位节)。
2. **分支不被占用才可创建**:分支被工作树占用期间,其他目录禁止 checkout/再建;TaskView 与 `git worktree list` 双查由 new-worktree.sh 前置自动执行。
3. **分支名与内容未经开发者确认不得建树**:分支名、一句话工作内容、基分支(默认 master,非 master 属特殊必要须开发者明确批准)、将分配的端口/库名先报开发者确认。
4. **端口/库名一律走脚本**:禁止手工挑端口、禁止绕过本技能 scripts/new-worktree.sh 手工建业务树(分配记录会失真)。
5. **编号任务分支未登记不算建完**:脚本尾部推送分支后调用 `node scripts/taskview/register.mjs --task-id <TYPE-N> --slug <slug> --branch <branch>` 登记 `pending` 任务并核对结果,自检输出为 PASS 才算建完;全编号类型(AXY/FIX/REF/PERF/CHORE/DOC/SKILL/CI/UI)均登记;dependabot 无编号不登记。
6. **准入依据按映射表核对**:各分支类型的流程路线与准入依据按[研发流程纪律](../../rules/研发流程纪律.md)分支流程映射表核对——feat 凭 story 批准与启动门放行,fix/refactor 凭对应类型技能(bug_fix/code_refactor)裁决结论(裁决判大半径而产物 docs/bugfix/<slug>.md、docs/refactor/<slug>.md 未落盘,同罪),docs/skill/ci/ui/perf/chore 按映射表对应场景核对,不在映射内的类型停止执行并请示开发者,不得自动补全。

## 工作流(三步)

| 步骤 | 一句话 | 细则 |
| --- | --- | --- |
| 1 | 按映射表核对流程路线与准入依据,向开发者报齐分支名/基分支/内容/负责人确认(编号可省略由脚本自动取号) | [references/steps/step-1.md](references/steps/step-1.md) |
| 2 | 跑 new-worktree.sh:自动完成占用双查/取号/基分支拉齐/建树/端口库分配/依赖安装/迁移与种子账户/推送与 TaskView 登记/自检输出 | [references/steps/step-2.md](references/steps/step-2.md) |
| 3 | 核对脚本自检 PASS/FAIL,检查属主窗口冲突,汇报树路径/分支/端口/库名与资源纪律 | [references/steps/step-3.md](references/steps/step-3.md) |

## 合理化对照表

| 借口 | 裁决 |
| --- | --- |
| 直接 checkout 分支干活,不建树 | 涉及并行开发的任务必须一树一分支;单窗口小任务经开发者明确同意才可跳过 |
| 基分支随手挑一个 | 基分支默认 master;非 master 属特殊必要,须经开发者批准并登记(.worktree-ports 第 6 列) |
| 端口冲突概率低,手选一个端口 | 端口/库名/Redis 分配一律走脚本(硬门禁 4) |
| 任务登记等树用起来再补 | 「准入即登记」——未登记不算建完(硬门禁 5) |
| 直接改 TaskView 页面或数据库补状态 | 状态变更统一走 `scripts/taskview/` 或 MCP 契约脚本,保持状态机与审计一致 |
| 脚本报错,手工重试一遍 | 原样呈报开发者;分配记录失真后患更大 |
| 手工 git pull/手工 push 建后步骤 | 基分支拉齐/推送/登记等待已并入 new-worktree.sh,绕行即破坏自检与登记(source of truth 在脚本输出) |

## 关联技能

- 后置:开发完成后走 worktree-pr 技能(分支合并 + 工作树清理,准出由本地脚本登记 TaskView)。