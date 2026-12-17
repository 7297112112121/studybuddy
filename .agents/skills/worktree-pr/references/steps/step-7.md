# 步骤 7：收尾验证与报告

- `git log -1` 显示 squash 提交且带 `(#<N>)` 后缀;主树 status 干净;
- 输出收尾报告:PR 链接、squash commit 摘要、已删除的分支与库、基分支新 HEAD、事件流准出核对结果、`node scripts/ai-state/replay.mjs ready` 可准入清单(下一任务入口)。
