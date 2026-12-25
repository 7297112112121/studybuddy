# 步骤 5：校验交付

四项校验任一不过,修复后重跑,不过不交付(硬门禁 5):

1. **discipline 校验**:`node .agents/skills/skill_optimize/scripts/check-discipline-bindings.mjs` 通过;
2. **链接核对**:遍历改造文件的相对链接,目标文件存在;grep 确认无 `references/workflow.md` 类悬空引用残留(代码块内的示例链接属误报,人工甄别);
3. **体量复测**:复跑步骤 1 扫描,改造文件达到预期体量(单 step 文件 ≤约 2.5k 字符),与方案对比一致;
4. **上下文工程核对**:改造文件不含重复注入、跨步预读、双真源、会话内工具热加载引导;不合规属行为语义问题则退回 skill_create/bug_fix,不在瘦身范围擅自改。

交付物:改造文件清单、体量前后对比、校验输出;分支收束归 worktree-pr(主树执行)。
