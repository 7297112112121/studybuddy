# 步骤 4：汇报与收束

- 汇报:任务完成度对照 plan.md 波次表、各轨测试证据(命令与结果)、遗留项与待对齐项、设计缺陷裁定记录;
- 回填 plan.md 第 4 节遗留项与第 5 节收束记录(计划完成度、收口验证一行结论、设计回流/遗留指针、收束日期),status 置 done;plan.md 随分支保留,不删除;
- 收口完成后交由 `product_acceptance` 按 story 验收标准做黑盒真实验收;验收完成后由开发者选择是否 `product_retro` 复盘,再走 `worktree-pr`;
- 提交 / PR 由开发者决定;分支收束走 worktree-pr。