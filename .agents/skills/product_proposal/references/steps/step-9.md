# 第 9 步：评审修订与批准正式化

- **输入**：proposal 草稿；评审人名单。
- **动作**：
  1. 提请评审——用户评审（提出者）、架构评审、安全评审按需组织；每轮意见记入主文 4.2（评审人、意见、处理结果），未决项记入主文第 3 节；
  2. 修订——按意见修订草稿，version 保持 0.x、status 回 draft 再提下一轮；驳回则 status 改 rejected 并记录原因；
  3. 批准——**指定审批人**批准（禁止以「用户批准」名义无记录放行）：审批记录写入主文 4.3（审批人、日期、结论），version 升为 1.0，status 改 approved（附录 version/status 跟随主文）；同会话多产物待批时合并一次呈报，审批记录仍逐项登记；批准时 A-x 状态统一收敛为「已确认（日期）」，主文第 3 节对应行状态同步为已决并与 4.3 一致，AI 提案裁定方以「AI（提出者追认）」记录；
  4. 触发衔接技能——触发 `/product_design`；交接四项：业务约束（主文第 1 节、附录第 5 节）、质量目标（附录第 6 节）、风险清单（TR-x）、未决项（C-x），并传递档位（proposal frontmatter `tier`）。
- **输出**：approved 状态的 proposal + 衔接技能交接清单。
- **核对**：批准前逐项核对 [../checklist-post.md](../checklist-post.md)（生成后 F-01~F-10）。
- **完成标准**：审批记录、未决项记录齐备；A-x 状态已收敛；批准后 version = 1.0；未决项已明确裁决方。

## 评审与状态流转规则

```
draft ──提请评审──> pending_review ──指定审批人批准──> approved
                          │                              │
                          ├──驳回──> rejected             └──被新 proposal 替代──> superseded
                          └──退回修改──> draft
```

- 流转图与版本规则见 [../../SKILL.md](../../SKILL.md)「硬门禁 4」。
- 评审意见必须留痕：采纳/不采纳均记入 4.2，不采纳须写理由。
- 批准是唯一入口：草稿（0.x）无论多完善，未经指定审批人批准不得标记 approved，不得触发衔接技能。
- 批准后修订：回 pending_review 重走评审，version 按 SemVer 递增（实质性修订升次版本号，重大重写升主版本号）；被新 proposal 替代时旧文档 status 改 superseded 并注明后继文档。

## 衔接技能触发条件

| 条件 | 动作 |
| ---- | ---- |
| proposal approved | 触发 `/product_design`，传递四项交接内容（架构设计不得自行裁决未决项，须回流提出者） |
| proposal rejected / superseded | 不触发任何衔接技能；rejected 修订后从第 8 步重新进入流程 |
| proposal 存在开放未决项 | 仍可触发，但交接清单中未决项必须原样传递，衔接技能不得自行裁决 |
