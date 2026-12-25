---
name: skill_create
description: 当开发者要求创建新的本地技能(SKILL)时使用——把业务需求转化为符合渐进式披露规范的技能包(SKILL.md + references/ + templates/)。触发语如「写个技能」「新建一个 SKILL」「把这段流程做成技能」。升级既有技能不在本技能范围;引入 rules 规则时必须声明 discipline 字段。
discipline:
  - 上下文工程纪律.md
---

# 技能创建(skill_create)

## 定位

接收开发者的业务需求,生成符合渐进式披露规范的本地技能包。纪律依赖声明规则:技能引入 `.agents/rules/` 下的规则文件时,frontmatter 以 `discipline` 列表声明规则文件全名,校验脚本按文件名全名对比(见硬门禁 2)。

## 开始时声明

「我正在使用 skill_create 技能创建技能 `<name>`,先复述需求边界,确认后进入生成流程。」

## 硬门禁(HARD-GATE)

1. **复述确认**:未经开发者确认需求复述,不得开始生成技能包。
2. **纪律依赖声明**:新建/修改 SKILL 引入 rules 规则时,frontmatter 必须以 `discipline` 列表声明引入的规则文件全名(含 `.md`);声明的文件必须实际存在于 `.agents/rules/`,不存在即先确认文件名或补齐规则文件,禁止臆测路径。
3. **候选结构未确认不落盘**:技能包文件树与硬门禁清单未经开发者选定不得写入文件。
4. **不复制纪律正文**:技能只写消费方式(指向 `.agents/rules/` 下文件路径)与缺失行为,不复制纪律规则正文。
5. **上下文工程合规**:技能工作流不得要求重读已在上下文出现的内容、不得整段重复注入、按需加载;不得引导会话内热加载或切换工具(见 上下文工程纪律)。

## 工作流

| 步骤 | 一句话 | 细则 |
| --- | --- | --- |
| 1 | 复述需求与边界,等待开发者确认 | [references/steps/step-1.md](references/steps/step-1.md) |
| 2 | 技能目录规划,输出技能包文件树与 discipline 声明清单,候选经确认 | [references/steps/step-2.md](references/steps/step-2.md) |
| 3 | 编写 SKILL.md 主控文件(骨架模板) | [references/steps/step-3.md](references/steps/step-3.md) |
| 4 | 编写 references/ 细化规范(含 steps/ 拆分约定)与 templates/ 落盘模版 | [references/steps/step-4.md](references/steps/step-4.md) |
| 5 | 自检清单核对后交付 | [references/steps/step-5.md](references/steps/step-5.md) |

## 关联技能

- 前置:无;需求来源为开发者的业务需求描述。
- 后置:新技能入库后,`node .agents/skills/skill_create/scripts/check-discipline-bindings.mjs` 校验 discipline 声明与 `.agents/rules/` 文件名一致;分支创建归 worktree-create。
