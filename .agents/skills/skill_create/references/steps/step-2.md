# 步骤 2：技能目录规划

- 输出技能包文件树结构(如 `my_skill/SKILL.md`、`references/steps/step-N.md`、`templates/xxx.md`);
- 列出该技能引入的 rules 规则文件清单;新建/修改 SKILL 引入 rules 规则时必须声明 `discipline` 字段,声明的文件名必须与 `.agents/rules/` 下实际文件全名一致,不一致先确认文件名或补齐规则文件,再继续;技能含上下文注入或工具调用步骤时清单列入 `上下文工程纪律.md`;
- 文件树与 discipline 声明清单经开发者确认后才落盘。
