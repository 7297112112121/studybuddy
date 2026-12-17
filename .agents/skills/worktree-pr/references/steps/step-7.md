# 步骤 7：收尾验证与报告

- `git log -1` 显示 squash 提交且带 `(#<N>)` 后缀;主树 status 干净;
- 生成交接块:按任务号落盘主树 `handoff/<TASK-ID>.md`(固定目录一任务一文件,禁 latest.md 单文件防并行覆盖),内容三节——下一任务入口 / 开放挂账 / 晋级教训指针,上游契约只留指针不复述;落盘路径随收尾报告输出;
- 输出收尾报告:PR 链接、squash commit 摘要、已删除的分支与库、基分支新 HEAD、事件流准出核对结果、`node scripts/ai-state/replay.mjs ready` 可准入清单(下一任务入口)。
