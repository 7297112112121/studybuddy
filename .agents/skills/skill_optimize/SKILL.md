---
name: skill_optimize
description: 当开发者要求优化/瘦身既有技能时使用——体量审计、渐进式披露改造、references 按步拆分(steps/step-N.md)、去重防双真源、校验交付。触发语如「优化这个技能」「技能瘦身」「拆分 references」「审计技能体量」。新建技能归 skill_create;行为缺陷修复归 bug_fix;分支建树与收束归 worktree-create/worktree-pr,均不在本技能范围。
discipline:
  - 上下文工程纪律.md
---

# 技能优化(skill_optimize)

## 定位

既有技能优化改造的元技能:把仓库已实践的优化形态(轻主控+按步细则,拆分约定见 skill_create step-4)审计、落地为技能文件改造。改造对象是 `.agents/skills/` 下技能包的 SKILL.md 与 references/;产出为文件重排,不改技能行为语义。审计项含上下文工程合规。

**开始时声明**:「我正在使用 skill_optimize 技能优化技能 `<name>`,先做体量审计。」

## 何时使用 / 不使用

**使用**:开发者要求优化既有技能、瘦身 SKILL.md、拆分 references、审计技能体量、消除技能内双真源。

**不使用**:

- 新建技能——归 skill_create;
- 技能承载的流程存在行为缺陷——归 bug_fix;
- 建树与收束——归 worktree-create / worktree-pr。

## 硬门禁(HARD-GATE)

1. **方案批准门**:优化方案(拆分模式、删除清单、归属结论)未经开发者批准不得落盘——本门即 AGENTS.md「编码实现前提请用户审查」在技能文件改造上的承载点。
2. **单真源**:被拆分/被合并的原文件必须删除(git rm),禁止新旧并存;SKILL.md 及全库引用改为直链,拆完须核对无悬空引用。
3. **行为语义不变**:只做文件重排与去重,不改流程步骤语义、不改门禁结论;frontmatter 的 description/discipline 不经开发者确认不变(触发语义是技能身份)。
4. **不复制纪律正文**:纪律规则只写消费方式(指向 `.agents/rules/` 路径)与缺失行为。
5. **校验关**:落盘后必跑 `node .agents/skills/skill_optimize/scripts/check-discipline-bindings.mjs` + 相对链接核对 + 体量复测,任一不过不交付。

## 流程

| # | 步骤 | 一句话 | 细则 |
| - | ---- | ------ | ---- |
| 1 | 体量审计 | 全库 references 扫描(wc -m),按阈值(单文件超约 2k 字符或步骤数多)列超限清单 | [references/steps/step-1.md](references/steps/step-1.md) |
| 2 | 方案设计 | 定拆分模式(steps/step-N vs 单用途文件)、总则归属、删除清单 | [references/steps/step-2.md](references/steps/step-2.md) |
| 3 | 开发者批准(门) | 方案报批,含分支名/编号建树确认 | [references/steps/step-3.md](references/steps/step-3.md) |
| 4 | 拆分落盘 | 建 steps/step-N.md、SKILL.md 步骤表直链、git rm 旧文件 | [references/steps/step-4.md](references/steps/step-4.md) |
| 5 | 校验交付 | discipline 校验+链接核对+体量复测,不过不交付 | [references/steps/step-5.md](references/steps/step-5.md) |

## 合理化对照表

| 借口 | 现实 |
| ---- | ---- |
| 「顺手直接拆了,方案不用批」 | 拆分涉及删除文件与语义归属判断;未经批准落盘 = 擅自决定技能结构(硬门禁 1) |
| 「旧 workflow.md 先留着,慢慢迁」 | 新旧并存 = 双真源,读旧文件即前功尽弃;git rm 是拆分的一部分(硬门禁 2) |
| 「description 顺手改准确点」 | description 决定触发时机,改动即改变技能身份;须开发者确认(硬门禁 3) |
| 「重复内容两边都留,更保险」 | 与门禁/步骤边界重复的节是双真源,裁决一次、引用一处 |
| 「链接 eyeball 一下就行」 | 拆分后相对路径全部变化(../ 层数 +1),必跑脚本核对,眼查必漏(硬门禁 5) |

## 关联技能

- 前置:无;需求来源为开发者的优化诉求。
- 后置:改造完成经 worktree-pr 收束;新建技能归 skill_create(其 step-4 承载拆分约定,本技能按约定执行)。
