# 第 8 步：编写 proposal 草稿并自检

- **输入**：第 1–7 步全部产出。
- **动作**：按两段式落盘到 `docs/product/AXY-<N>-<slug>/`（与 story.md 同目录；故事分支 `feat/AXY-<N>-<slug>` 上进行）：主文 [../../templates/proposal.md](../../templates/proposal.md) → `proposal.md`，附录 [../../templates/proposal-appendix.md](../../templates/proposal-appendix.md) → `proposal-appendix.md`；version 0.x，status draft（附录跟随主文）。
- **体量门**：普通档主文 ≤10KB——只留跨会话协作内容（范围与建模、评审与审批记录、design 输入）；现状差距/背景叙述压缩为表格或契约引用，实现细节与验收展开只留附录。轻量档（`tier: light`）：主文 ≤5KB、附录 ≤6KB，五项最小集各留最小行。
- **自检**：逐项核对 [../checklist-mid.md](../checklist-mid.md)——模板完整性（章节齐全、顺序正确）、一致性（矩阵/建模/映射相互引用成立）、frontmatter 与版本状态规则。
- **输出**：proposal 草稿文件。
- **完成标准**：checklist-mid 全部通过；空章节均写「不适用/无」并说明理由（条件节除外，无内容整节省略）；无「本期不做/延后」项的分析内容残留。
