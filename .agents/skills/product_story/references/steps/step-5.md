# 步骤 5：落盘故事

落盘两段式：

- **编号未下发**：按 [../../templates/user-story.md](../../templates/user-story.md) 以「待编号」平铺写入 `docs/product/<feature>.md`。
- **取号后同一动作**：创建 `docs/product/AXY-<N>-<slug>/` 目录（目录由本技能创建），迁入 `story.md`，回填编号，并在 `docs/product/index.md` 总览表登记一行（表尾追加，后合者 rebase 即解；总览表不含依赖列——依赖真源是事件流 deps_declared，经 ai-state-register workflow 登记）。

DoD 不复制样板：唯一真源是 [../dod.md](../dod.md)，故事只登记「工作项（本故事特有）」。
