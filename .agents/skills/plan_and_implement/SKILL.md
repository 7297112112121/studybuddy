---
name: plan_and_implement
description: 当 product_design 已完成设计产出、需要进入落地时使用——承接其设计产出与 plan.md(实施计划初稿)任务池做波次编排与 TDD 实现(先红后绿),波次与执行记录回填 plan.md。触发语如「按实现计划开始实现」「开始落地」。硬边界——波次计划未经批准不写实现代码、严禁修改测试断言、不重新设计、设计缺陷回流 product_design;缺陷修复归 bug_fix。开发者在任意环节可驳回,技能回到对应步骤迭代。
discipline:
  - 编码排版纪律.md
  - 校验纪律.md
  - 异常处理纪律.md
  - 代码目录.md
  - 接口测试纪律.md
  - e2e测试纪律.md
---

# 计划与实现(plan_and_implement)

## 概述

承接 product_design 的**设计产出**(接口契约、全红测试空壳、后端空骨架、前端骨架与 `plan.md` 实施计划初稿),完成「波次编排 → 批准 → TDD 实现 → 收口验证」。**不再重写业务任务分解**——plan.md 第 1 节任务池即任务池。本技能**可以且必须运行测试**——全红测试空壳即 TDD 的 red 基线,每个任务让红靶变绿;前端组件视觉细节是首波常规任务。提交与推送不擅自。

**边界**:文案小改与缺陷修复不在本技能范围;设计产出不齐备(缺契约 / 测试空壳 / 骨架 / plan.md)不接管,回流 product_design 补齐。

**开始时声明**:「我正在使用 plan_and_implement 技能为 <特性名> 做计划与落地实现。」

## 硬门禁(HARD-GATE)

1. **计划批准门**:波次执行计划未经开发者批准,不得写任何实现代码;本门即 AGENTS.md「编码实现前提请用户审查」的承载点,批准后按任务书落码。波次表、编排依据与批准记录写入 plan.md,批准后 version 1.0、status approved。
2. **不重新设计**:实现只做执行,不推翻设计决策;发现设计缺陷停手裁定(判定原则见迭代原则)——小修正经开发者确认后改,并登记 plan.md 第 3 节执行记录、在 design.md 第 6 节追加修订;结构性改动回流 product_design;**严禁在本技能中直接修改测试断言**(测试是设计技能产出的契约,随波次计划批准门确认)。
3. **TDD 纪律**:每任务先红后绿——先跑测试靶确认红,再最小实现,再绿;不允许跳过红直接写实现;不允许为实现变绿而改测试断言语义。
4. **并行判据**:任务同时满足三条才可同波并行——无共享文件落点、无接口依赖、无同一 schema / 迁移文件变更;拿不准就串行。
5. **提交与推送归开发者**:收口全绿后汇报,提交 / PR 由开发者决定,分支收束走 worktree-pr 技能,本技能不擅自提交推送。
6. **运行输出收敛**:跑测试/预检命令一律经窄过滤收敛输出,禁止服务端日志(pino JSON)整段回显进上下文(细则见 [references/steps/step-3.md](references/steps/step-3.md))。
7. **测试经济门**:同一测试连续失败 2 次即退出修复循环转入诊断/回滚;新测试须有独家 mutation kill 贡献(`unique_kills > 0`)方可入永久套件,无贡献仅作一次性探针运行后丢弃;缩减/退出须附 kill-set 非回退证书,回退即拒绝;禁止以覆盖率或测试数量作为优化目标;协议真源 `.agents/skills/plan_and_implement/references/tdd-eval/protocol/default.json` 与 `RULES.md`。

## 迭代原则

- 计划驳回 → 回步骤 1 修订波次编排;
- 某任务失败 → 回该任务,受牵连的波次重排,未受影响的已绿任务不推翻;
- **设计缺陷判定原则**:测试跑红但接口契约没变,是代码写错了 → 在本技能内修;发现契约参数无法满足基本流、测试断言逻辑冲突 → **立刻停手**,汇报并回流 product_design。

## 流程

| # | 步骤 | 一句话 | 细则 |
| - | ---- | ------ | ---- |
| 0 | 前提校验与物料读取 | 功能分支与设计产出物齐备性校验,缺测试空壳/契约/plan.md 即打回 | [references/steps/step-0.md](references/steps/step-0.md) |
| 1 | 波次编排与计划批准(门) | plan.md 任务池即任务池,写入波次表+波次图与批准记录,批准后放行 | [references/steps/step-1.md](references/steps/step-1.md) |
| 2 | 按波次实现与边界控制 | 逐波 TDD 红→绿,主/子 Agent 分派与冲突熔断,整波全绿才开下一波 | [references/steps/step-2.md](references/steps/step-2.md) |
| 3 | 收口验证 | 集成+E2E+dev 冒烟+静态验证,只跑本特性范围;输出经窄过滤收敛 | [references/steps/step-3.md](references/steps/step-3.md) |
| 4 | 汇报与收束 | 对照波次表汇报并回填 plan.md 收束记录,plan.md 保留,提交/PR 归开发者 | [references/steps/step-4.md](references/steps/step-4.md) |

## 反模式对照表

见 [references/anti-patterns.md](references/anti-patterns.md)(按需读)。

## 产出物

- `docs/<user-story|admin-story>/AXY-<N>-<slug>/plan.md`（更新回填：波次编排与编排依据、计划批准记录、执行记录、遗留项、收束记录；随分支收束提交，不删除）
- 各任务实现代码(红→绿记录)、收口验证证据(集成测试/E2E/lint/类型检查)、汇报与遗留项清单(含待对齐项、设计缺陷裁定记录)

## 关联技能

- 前置:`product_design`(设计产出与 plan.md 初稿)。
- 后置:`product_acceptance`(按 story 验收标准黑盒真实验收);验收完成后可选 `product_retro` 复盘;分支收束统一走 `worktree-pr`。