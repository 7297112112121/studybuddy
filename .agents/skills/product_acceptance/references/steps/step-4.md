# 步骤 4:判定矩阵与报告

**输入**:步骤 3 的逐条结果与证据。

1. 汇总 AC 矩阵:`AC 编号 | AC 摘要 | 结论(通过/未通过/阻塞) | 证据 | 备注`;
2. 未通过项逐条写明实际现象、期望差异、初步归属建议(实现缺陷 → bug_fix / 回流 plan_and_implement;设计缺陷 → product_design),不在本技能修复;
3. 按 `templates/acceptance-report.md` 写入 `docs/<user-story|admin-story>/AXY-N-<slug>/acceptance.md`,日期用当天日期,AC 摘要不复制全文验收标准;
4. 验收结论:
   - 全部通过 → 结论「验收通过」;
   - 有未通过或阻塞 → 结论「验收未通过」或「部分阻塞」,列出待决策项,不宣称通过。

**DoD**:`acceptance.md` 已落盘且矩阵覆盖全部 AC;每条非通过项有现象与去向;未提交未推送。
