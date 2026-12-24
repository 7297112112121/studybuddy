# 步骤 5：落盘故事

- **顺延取号**：运行 `node scripts/taskview/numbering.mjs next-id AXY`，结合 TaskView 任务与冻结编号基线取 max+1 编号（数据来源唯一真源为 TaskView 任务管理），不得复用编号。
- **建目录落盘**：按 [../../templates/user-story.md](../../templates/user-story.md) 按 frontmatter `role` 落侧目录：student → `docs/user-story/AXY-<N>-<slug>/`、admin → `docs/admin-story/AXY-<N>-<slug>/`（目录由本技能创建），写入 `story.md` 并填编号；frontmatter `role/status/depends/epic/priority/points` 是 TaskView 故事 graph 的机器真源，落盘即填写。
- **登记任务**：任务登记由建树脚本承接；无独立总览表，故事总览唯一真源是 TaskView 任务管理。
- **镜像投影**：运行 `node scripts/taskview/mirror-stories.mjs` 把 frontmatter 投影为依赖边与 `story:*`/`epic:*` 标签；故事依赖或状态（批准/缓办/不做）变化后重跑，契约见 `docs/adr/taskview.md`「故事 graph 镜像」节。

DoD 不复制样板：唯一真源是 [../dod.md](../dod.md)，故事只登记「工作项（本故事特有）」。
