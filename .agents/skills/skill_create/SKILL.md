---
name: skill_create
description: 当开发者要求创建新的本地技能(SKILL)时使用——把业务需求转化为结构清晰、约束严格、符合渐进式披露规范的技能包(SKILL.md + references/ + templates/);触发语如「写个技能」「新建一个 SKILL」「把这段流程做成技能」「出一个技能包」。升级既有技能不在本技能范围;新建/修改技能引入 rules 规则时必须按本技能硬门禁声明 discipline 字段。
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

## 工作流

| 步骤 | 一句话 | 细则 |
| --- | --- | --- |
| 1 | 复述需求与边界,等待开发者确认 | [references/workflow.md](references/workflow.md) |
| 2 | 技能目录规划,输出技能包文件树与 discipline 声明清单,候选经确认 | 同上 |
| 3 | 编写 SKILL.md 主控文件 | 同上 |
| 4 | 编写 references/ 细化规范与 templates/ 落盘模版 | 同上 |
| 5 | 自检清单核对后交付 | 同上 |

## 关联技能

- 前置:无;需求来源为开发者的业务需求描述。
- 后置:新技能入库后,`node scripts/check-discipline-bindings.mjs` 校验 discipline 声明与 `.agents/rules/` 文件名一致;分支创建归 worktree-create。
