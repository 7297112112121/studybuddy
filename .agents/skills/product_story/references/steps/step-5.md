# 步骤 5：落盘故事

- **顺延取号**：运行 `node scripts/taskview/numbering.mjs next-id AXY`，结合 TaskView 任务与冻结编号基线取 max+1 编号（数据来源唯一真源为 TaskView 任务管理），不得复用编号。
- **建目录落盘**：按 [../../templates/user-story.md](../../templates/user-story.md) 创建 `docs/product/AXY-<N>-<slug>/` 目录（目录由本技能创建），写入 `story.md` 并填编号；frontmatter `status/depends/epic/priority/points` 是 TaskView 故事 graph 的机器真源，落盘即填写。
- **登记总览**：在 `docs/product/index.md` 总览表登记一行（表尾追加，后合者 rebase 即解；总览表不含依赖列——依赖真源是 TaskView 依赖图）。
- **镜像投影**：运行 `node scripts/taskview/mirror-stories.mjs` 把 frontmatter 投影为依赖边与 `story:*`/`epic:*` 标签；故事依赖或状态（批准/缓办/不做）变化后重跑，契约见 `docs/dev/taskview.md`「故事 graph 镜像」节。

DoD 不复制样板：唯一真源是 [../dod.md](../dod.md)，故事只登记「工作项（本故事特有）」。
