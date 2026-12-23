# 步骤 3：开发者批准(批准门)

向开发者报齐并等待批准:

- 优化方案(步骤 2 产出:逐技能动作表 + 预期体量对比);
- 承载分支:任务编号经 `node scripts/taskview/numbering.mjs next-id SKILL` 分配,建树归 worktree-create 技能(分支名 `skill/SKILL-<N>-<slug>`,经开发者确认);
- frontmatter 是否有改动(有则逐字展示,经确认才可变);
- 驳回则回步骤 2 修订;批准后进步骤 4 落盘。

若树已建(开发者在既有树上发起),本步只报方案批准,不重复建树。
