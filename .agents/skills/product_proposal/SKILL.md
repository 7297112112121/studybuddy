---
name: product_proposal
description: 将已批准的用户故事转化为经评审批准的 SDD proposal——覆盖故事澄清、现状复查、范围决策、业务建模、技术可行性、质量属性评估、验收与测试策略、评审修订与批准正式化;批准后触发 /backend_architecture_design 与 /frontend_architecture_design。触发:用户要求编写/评审/批准 product proposal,或提供 story 要求进入 proposal 阶段。用户故事尚不存在或未经结构化时用 product_design,不应触发本技能。
---

# 产品提案（product_proposal）

**开始时声明**：「我正在使用 product_proposal 技能将该用户故事转化为 proposal。」

## 概述

产品侧第二技能，上游为 product_design（已批准的用户故事），下游为 backend_architecture_design / frontend_architecture_design。本技能把一个已批准的用户故事转化为**经评审、经批准的 proposal**——需求规范文档。proposal 装载故事装不下的规范内容：现状差距、范围与非目标、业务建模、技术可行性、质量属性、测试策略与审批记录。

**硬边界：本技能不写详细前后端架构设计。** 数据模型 DDL、接口/读写服务签名、组件树、布局骨架等详细设计全部交给衔接技能；本技能止步于「方案与技术可行性」层面的实现路径与约束。

## 何时使用 / 不使用

**使用**：用户要求编写/评审/批准 product proposal；提供了 story 要求进入 proposal 阶段；既有 proposal 需要评审修订或批准正式化。

**不使用**：

- 用户故事尚不存在或未经结构化——用 product_design；
- proposal 已批准、要进入开发落地——用 backend_architecture_design / frontend_architecture_design；
- 纯技术决策（选库、目录结构等）——走 ADR 流程；
- 业务逻辑实现与测试代码——归 plan_and_implement 及开发侧流程。

## 硬门禁（HARD-GATE）

1. **输入缺失不臆造。** story、验收标准、约束、相关文档任一缺失时，列待澄清问题向提出者求证并记入 proposal 第 1 节；story 中不存在的需求禁止自行添加。
2. **事实与决策分开。** 第 2 步现状复查只写事实，第 3 步范围决策只写决策；两者禁止混写在同一输出中。
3. **草稿未经评审不得批准。** 状态必须经 pending_review 后才能 approved；批准必须由**指定审批人**作出并记录审批记录（审批人、日期、结论），禁止无审批记录放行，禁止以「用户批准」名义绕过记录。
4. **状态与版本规则。** 草稿 version 为 0.x、status 为 draft 或 pending_review；批准后 version 升为 1.0、status 为 approved。status 枚举仅 draft / pending_review / approved / rejected / superseded。
5. **不越界。** 第 1 步不得给出最终可行性结论；第 3 步只做范围决策；第 5 步只做技术可行性不重复范围决策；安全（注入、越权、审计）统一放第 6 步安全评估；历史质量基线与历史事故只在第 2 步查一次。
6. **禁止复制模板空章节。** 某节无内容时写「不适用/无」并说明理由；禁止对「本期不做/延后」的功能做技术可行性或质量分析。
7. **单 proposal 迭代。** 一次只处理一个故事的一个 proposal，禁止批量产出。

## 输入

| 输入 | 说明 | 缺失时 |
| ---- | ---- | ------ |
| story 文档 | `docs/product/AXY-<N>-<slug>/story.md`，已批准 | 列待澄清问题，不启动第 2 步 |
| 验收标准 | story 内的 AC | 同上 |
| 约束 | 提出者声明的业务/合规/时间约束 | 同上 |
| 相关 ADR / 架构文档 / 已有 proposal | `docs/dev/adr/`、`docs/dev/`、`docs/product/` 相邻条目 | 记「无」并说明检索范围 |
| 历史质量基线与事故记录 | 既有测试纪律文档中的合格线、既往事故与技术债 | 记「无」并说明检索范围 |

## 工作流（9 步，按顺序执行）

| # | 步骤 | 一句话 | 详细规范 |
| - | ---- | ------ | -------- |
| 1 | 输入校验与故事复述澄清 | 复述角色/目标/价值，列假设与待澄清问题；**不做可行性结论** | [references/workflow.md](references/workflow.md) |
| 2 | 现状与影响面复查 | 功能匹配矩阵 + 相关模块/依赖/历史决策/质量基线/事故/技术债，**只写事实** | 同上 |
| 3 | 范围决策 | 本期要做/不做/延后 + 理由 + 非目标，**只写决策** | 同上 |
| 4 | 业务建模 | 实体聚合、关系边界、状态机、规则不变量、权限矩阵、领域事件、外部依赖与数据所有权 | [references/modeling-guide.md](references/modeling-guide.md) |
| 5 | 方案与技术可行性 | 实现路径、迁移、集成、权限模型、可测试性、技术风险；**不做详细架构设计** | workflow.md |
| 6 | 质量属性评估 | 性能/安全/可靠性/兼容性/可观测性/合规，每项基线/目标/验证方式；安全覆盖注入、越权、审计 | workflow.md |
| 7 | 验收标准与测试策略 | AC 映射到业务规则、状态转换、领域事件；测试要点、成功指标、监控指标 | workflow.md |
| 8 | 编写 proposal 草稿并自检 | 按 [templates/proposal.md](templates/proposal.md) 落盘，version 0.x，status draft，逐项自检 | [references/checklist.md](references/checklist.md) |
| 9 | 评审修订与批准正式化 | 评审→修订→指定审批人批准→version 1.0→触发衔接技能 | workflow.md |

## 状态流转

```
draft ──提请评审──> pending_review ──指定审批人批准──> approved
                          │                              │
                          ├──驳回──> rejected             └──被新 proposal 替代──> superseded
                          └──退回修改──> draft
```

- 草稿：version 0.x，status draft；提交评审后 status 改 pending_review。
- 批准：version 升 1.0，status approved，记录审批人、日期、结论于第 11 节。
- 批准后修订：回到 pending_review 重新评审，version 按 SemVer 递增（实质性修订升次版本号，重大重写升主版本号）；替代旧 proposal 时旧文档 status 改 superseded 并注明后继文档。

## 输出物

- `docs/product/AXY-<N>-<slug>/proposal.md` — proposal 本体（与 story.md 同目录，模板见 [templates/proposal.md](templates/proposal.md)）
- 第 9 步批准后向衔接技能传递的交接清单：业务约束、质量目标、风险清单、未决项

## 衔接技能

proposal 获批准（status approved、version 1.0）后，按特性涉及面触发 `/backend_architecture_design` 和/或 `/frontend_architecture_design`，**两者可并行**。交接内容固定四项：

1. **业务约束**：第 4 节业务建模（实体/状态机/规则/权限/事件）与第 7 节实现约束；
2. **质量目标**：第 8 节各质量属性的基线/目标/验证方式；
3. **风险清单**：第 9 节技术风险与缓解；
4. **未决项**：第 11 节登记的全部未决项（架构设计不得自行裁决未决项，须回流提出者）。

被 rejected 的 proposal 修订后从第 8 步重新进入流程；superseded 的 proposal 不再触发衔接技能。

## 禁止事项

- 禁止跳过第 2 步现状复查、第 3 步范围决策、第 4 步业务建模。
- 禁止对「本期不做/延后」的功能做技术可行性和质量分析。
- 禁止把安全注入/越权只放在技术可行性中而不做第 6 步安全评估。
- 禁止草稿未经评审直接批准；禁止无审批记录、无未决项记录。
- 禁止复制模板空章节不填写；无内容时写「不适用/无」并说明理由。
- 禁止在本技能中写详细前后端架构设计。
- 禁止臆造 story 中不存在的需求；缺失信息列待澄清。

## 反模式对照表

| 借口 | 现实 |
| ---- | ---- |
| 「故事够清楚了，直接出方案」 | 跳过现状复查 = 在不知道已有什么的情况下做决策。第 2 步是第 3 步的前提 |
| 「事实和决策一起写省事」 | 混写后无法审计哪句是现状哪句是取舍。第 2/3 步分开输出 |
| 「小需求不用建模」 | 可以裁剪但不能为零：实体清单、状态机、业务规则、角色权限、领域事件五项是最小集 |
| 「安全问题到架构设计再管」 | 注入/越权/审计的基线与目标必须在本技能第 6 步定，架构设计只承接不定义 |
| 「提请者点头就算批准了」 | 批准 = 指定审批人 + 审批记录 + 状态流转。口头认可不入记录等于没批准 |
| 「延后的功能顺手评估一下」 | 对不做/延后项做可行性或质量分析 = 白耗且误导评审。禁止 |
| 「可行性结论先写在澄清阶段垫场」 | 第 1 步只复述与提问；结论在第 5、6 步给，前置结论会锁死后续调查 |
| 「模板里用不上的章节直接删」 | 章节顺序固定；无内容写「不适用/无」并说明理由，删章节 = 破坏评审对照 |
