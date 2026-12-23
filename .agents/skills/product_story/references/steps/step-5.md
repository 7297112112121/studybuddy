# 步骤 5：落盘故事

- **顺延取号**：运行 `node scripts/taskview/numbering.mjs next-id AXY`，结合 TaskView 任务与冻结编号基线取 max+1 编号（数据来源唯一真源为 TaskView 任务管理），不得复用编号。
- **建目录落盘**：按 [../../templates/user-story.md](../../templates/user-story.md) 创建 `docs/product/AXY-<N>-<slug>/` 目录（目录由本技能创建），写入 `story.md` 并填编号。
- **登记总览**：在 `docs/product/index.md` 总览表登记一行（表尾追加，后合者 rebase 即解；总览表不含依赖列——依赖真源是 TaskView 依赖图，经 `scripts/taskview/register.mjs --depends-on` 登记）。

DoD 不复制样板：唯一真源是 [../dod.md](../dod.md)，故事只登记「工作项（本故事特有）」。
