---
name: product_retro
description: 当开发者要求对已收束/已中断的任务或会话做复盘、归因返工与 token 浪费、沉淀候选规则时使用——证据驱动,产出复盘报告与候选规则,默认只落盘 `.agents/skills/product_retro/retro/` 主树本地,不直接改纪律与技能。触发语如「复盘一下」「收束后复盘」「沉淀教训」「这次返工归个因」「retro」。缺陷修复归 bug_fix,新技能创建归 skill_create,既有技能瘦身归 skill_optimize,规则晋级分支建树归 worktree-create,均不在本技能范围。
---

# 产物复盘(product_retro)

## 定位

对单个任务( Trace 入口为 TYPE-N 编号)或一段会话经历做证据驱动复盘:压缩经历 → 归因 → 候选规则 → 去重冲突 → 分层落盘建议 → 验证计划 → 报告。产物默认只写 `.agents/skills/product_retro/retro/`(主树本地,`.gitignore` 已忽略),**不直接修改** `.agents/rules/`、`AGENTS.md`、既有技能与脚本;候选晋级经开发者批准后走对应分支流程(SKILL-N/DOC-N)。

## 开始时声明

「我正在使用 product_retro 技能复盘 <TASK-ID/主题>,先收集物料,经历摘要经确认后进入归因。」

## 硬门禁(HARD-GATE)

1. **证据门**:候选规则必须附可回查的证据指针(TaskView 任务/文件:行/PR 号/交接块/口述日期),无证据不入候选。
2. **不直接改根**:根纪律(`.agents/rules/`、`AGENTS.md`)、既有技能、脚本、契约表一律不动,只输出候选清单;晋级动作归对应分支流程。
3. **单次不晋升**:一次偶然失败只记 candidate(同证 ≥2 次,或单次成本极高经开发者批准,才建议晋级 active)。
4. **不写过程**:报告只收归因与规则,禁止原始日志、工具原始输出、完整对话入盘。
5. **只读轨迹**:TaskView 任务只读查询走 `scripts/taskview/query.mjs`,禁止直接改 TaskView 数据库或其他任务数据;脚本黑盒契约以 `scripts/README.md` 为准。
6. **物料窄读**:大文档先标题/搜索/摘要按需取,禁止全文读取。

## 流程

| # | 步骤 | 一句话 | 细则 |
| - | ---- | ------ | ---- |
| 1 | 物料收集与经历压缩 | trace + 交接块 + 开发者口述,压缩为 ≤20 行经历摘要,经确认 | [references/steps/step-1.md](references/steps/step-1.md) |
| 2 | 归因与候选生成 | 现象→根因→候选规则(trigger/action/scope/evidence/TTL) | [references/steps/step-2.md](references/steps/step-2.md) |
| 3 | 去重与冲突核对 | 对照根纪律/纪律库/契约表/既有技能/存量候选,标新增/合并/冲突 | [references/steps/step-3.md](references/steps/step-3.md) |
| 4 | 分层落盘与验证计划 | L0~L4 分层建议,报告与候选落盘 `.agents/skills/product_retro/retro/` | [references/steps/step-4.md](references/steps/step-4.md) |
| 5 | 复检闭环 | 下轮复盘先读存量候选,核对命中/晋级/废弃 | [references/steps/step-5.md](references/steps/step-5.md) |

## 产出物

- `.agents/skills/product_retro/retro/<YYYY-MM-DD>-<TASK-ID>.md` 复盘报告(模板 [templates/retro-report.md](templates/retro-report.md))
- `.agents/skills/product_retro/retro/candidates.md` 候选规则库追加条目(模板 [templates/candidate-rule.md](templates/candidate-rule.md))
- 优化终点清单与需开发者裁决项(报告内承载,晋级动作归对应分支流程)

## 关联技能

- 前置:feat 故事链路中 `product_acceptance` 验收完成后可选触发复盘(见研发流程纪律分支流程映射)。
- 输入来源:worktree-pr step-7 交接块(`handoff/<TASK-ID>.md`)、TaskView `query.mjs trace`、incident 文档、开发者口述。
- 后置:规则晋级走 SKILL-N(skill_create)/DOC-N 分支;技能改造归 skill_optimize;新流程承载归 skill_create;缺陷修复归 bug_fix。
