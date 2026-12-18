# checklist-post —— 生成后核对（第 9 步评审与批准时核对）

批准前逐项核对；不通过时按「不通过时」列修复。

| # | 检查项 | 不通过时 |
| - | ------ | -------- |
| F-01 | 草稿已经至少一轮评审，评审意见记入 4.2（含不采纳理由） | 回评审 |
| F-02 | 未决项以「未决」类别记入主文第 3 节且裁决方/状态齐备 | 补登记 |
| F-03 | 审批记录记入 4.3：指定审批人 + 日期 + 结论；无「用户批准」式无记录放行 | 补审批记录 |
| F-04 | 状态流转合规：草稿未经评审不得 approved；rejected/superseded 已注明原因/后继 | 修状态 |
| F-05 | 版本规则合规：草稿 0.x + draft/pending_review；批准后 1.0 + approved | 修版本 |
| F-06 | reviewers / approvers 已填实际人员 | 补填 |
| F-07 | 批准后已触发衔接技能 product_design，交接四项（业务约束/质量目标/风险清单/未决项）完整传递 | 补交接 |
| F-08 | proposal 两文件落盘于 docs/product/AXY-<N>-<slug>/（proposal.md + proposal-appendix.md），与 story.md 同目录 | 移正位置 |
