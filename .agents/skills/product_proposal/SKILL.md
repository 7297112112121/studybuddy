---
name: product_proposal
description: 将已批准的用户故事转化为经评审批准的 SDD proposal,批准后触发 /product_design。触发条件——用户要求编写/评审/批准 product proposal,或提供 story 要求进入 proposal 阶段。用户故事尚不存在或未经结构化时用 product_story,不应触发本技能。
---

# 产品提案（product_proposal）

**开始时声明**：「我正在使用 product_proposal 技能将该用户故事转化为 proposal。」

## 概述

产品侧第二技能，上游为 product_story（已批准的用户故事），下游为 product_design（SDD 设计，代码即设计）。本技能把一个已批准的用户故事转化为**经评审、经批准的 proposal**——需求规范文档。proposal 装载故事装不下的规范内容：现状差距、范围与非目标、业务建模、技术可行性、质量属性、测试策略与审批记录。

**硬边界：本技能不写详细前后端架构设计。** 数据模型 DDL、接口/读写服务签名、组件树、布局骨架等详细设计全部交给衔接技能；本技能止步于「方案与技术可行性」层面的实现路径与约束。

## 何时使用 / 不使用

**使用**：用户要求编写/评审/批准 product proposal；提供了 story 要求进入 proposal 阶段；既有 proposal 需要评审修订或批准正式化。

**不使用**：

- 用户故事尚不存在或未经结构化——用 product_story；
- proposal 已批准、要进入开发落地——用 product_design；
- 纯技术决策（选库、目录结构等）——走 ADR 流程；
- 业务逻辑实现与测试代码——归 plan_and_implement 及开发侧流程。

## 硬门禁（HARD-GATE）

1. **输入缺失不臆造。** story、验收标准、约束、相关文档任一缺失时，列待澄清问题向提出者求证并记入 proposal 第 1 节；story 中不存在的需求禁止自行添加。
2. **事实与决策分开。** 第 2 步现状复查只写事实，第 3 步范围决策只写决策；两者禁止混写在同一输出中。
3. **草稿未经评审不得批准。** 状态必须经 pending_review 后才能 approved；批准必须由**指定审批人**作出并记录审批记录（审批人、日期、结论），禁止无审批记录放行，禁止以「用户批准」名义绕过记录。
4. **状态与版本规则。** status 枚举仅 draft / pending_review / approved / rejected / superseded，禁止枚举外状态；version 0.x 起草、批准升 1.0、批准后修订按 SemVer 递增——状态与版本规则仅承载于本技能，不外置纪律文件。
5. **不越界。** 第 1 步不得给出最终可行性结论；第 3 步只做范围决策；第 5 步只做技术可行性不重复范围决策；安全（注入、越权、审计）统一放第 6 步安全评估；历史质量基线与历史事故只在第 2 步查一次。
6. **禁止复制模板空章节。** 某节无内容时写「不适用/无」并说明理由；禁止对「本期不做/延后」的功能做技术可行性或质量分析。
7. **单 proposal 迭代。** 一次只处理一个故事的一个 proposal，禁止批量产出。
8. **依赖门控。** story「依赖」字段所列上游故事的分支未合并进 master 时，不得启动第 2 步现状复查与第 4 步业务建模——上游 story/proposal 是本技能的事实输入，树上不可见即输入缺失（同门禁 1）；第 1 步输入校验与故事复述可先行。

## 工作流（9 步，按顺序执行）

裁剪只裁步骤内深度、不裁步骤本身（小需求缩检索范围、压建模至最小五项、简质量维度）；模板章节不可删，不适用写「不适用/无」并说明理由；「不做/延后」项不进第 4–7 步分析。

| # | 步骤 | 一句话 | 细则 |
| - | ---- | ------ | ---- |
| 1 | 输入校验与故事复述澄清 | 复述角色/目标/价值，列假设与待澄清问题；**不做可行性结论** | [references/steps/step-1.md](references/steps/step-1.md) |
| 2 | 现状与影响面复查 | 功能匹配矩阵 + 相关模块/依赖/历史决策/质量基线/事故/技术债，**只写事实** | [references/steps/step-2.md](references/steps/step-2.md) |
| 3 | 范围决策 | 本期要做/不做/延后 + 理由 + 非目标，**只写决策** | [references/steps/step-3.md](references/steps/step-3.md) |
| 4 | 业务建模 | 实体聚合、关系边界、状态机、规则不变量、权限矩阵、领域事件、外部依赖与数据所有权 | [references/steps/step-4.md](references/steps/step-4.md) + [references/modeling-guide.md](references/modeling-guide.md) |
| 5 | 方案与技术可行性 | 实现路径、迁移、集成、权限模型、可测试性、技术风险；**不做详细架构设计** | [references/steps/step-5.md](references/steps/step-5.md) |
| 6 | 质量属性评估 | 性能/安全/可靠性/兼容性/可观测性/合规，每项基线/目标/验证方式；安全覆盖注入、越权、审计 | [references/steps/step-6.md](references/steps/step-6.md) |
| 7 | 验收标准与测试策略 | AC 映射到业务规则、状态转换、领域事件；测试要点、成功指标、监控指标 | [references/steps/step-7.md](references/steps/step-7.md) |
| 8 | 编写 proposal 草稿并自检 | 按 [templates/proposal.md](templates/proposal.md) 落盘，version 0.x，status draft，逐项自检 | [references/steps/step-8.md](references/steps/step-8.md) + [references/checklist.md](references/checklist.md) |
| 9 | 评审修订与批准正式化 | 评审→修订→指定审批人批准→version 1.0→触发衔接技能 | [references/steps/step-9.md](references/steps/step-9.md) |

## 状态流转

```
draft ──提请评审──> pending_review ──指定审批人批准──> approved
                          │                              │
                          ├──驳回──> rejected             └──被新 proposal 替代──> superseded
                          └──退回修改──> draft
```

状态流转操作语义见 [references/steps/step-9.md](references/steps/step-9.md)「评审与状态流转规则」。

## 分支衔接

**流程前后继**：上游——product_story（已批准用户故事）；下游——product_design（批准后触发）。

**proposal 随故事树进行**：story 已在主树落盘合并（见 product_story 分支衔接）；本技能在已建的故事树 `feat/AXY-<N>-<slug>` 上进行（同目录 `docs/product/AXY-<N>-<slug>/`），编写、评审、批准全部在该分支上进行；proposal 不单独收束合并，随故事分支在完工时一并经 worktree-pr 合并——story 小 PR 与故事完工 PR 各自独立。

**依赖门控**：story「依赖」字段所列上游故事的分支未合并进 master 时，第 2 步与第 4 步不得启动（硬门禁 8）；互不依赖的兄弟故事的故事分支可并行，合并顺序按 ai-state 事件流登记顺序。

## 输出物

- `docs/product/AXY-<N>-<slug>/proposal.md` — proposal 本体（与 story.md 同目录，模板见 [templates/proposal.md](templates/proposal.md)）
- 第 9 步批准后向衔接技能传递的交接清单：业务约束、质量目标、风险清单、未决项

## 衔接技能

proposal 获批准（status approved、version 1.0）后，触发 `/product_design`（统一 SDD 设计技能，覆盖前后端）；交接四项（业务约束、质量目标、风险清单、未决项）与触发条件细则见 [references/steps/step-9.md](references/steps/step-9.md)「衔接技能触发条件」。

被 rejected 的 proposal 修订后从第 8 步重新进入流程；superseded 的 proposal 不再触发衔接技能。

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
| 「上游分支还没合并，先按推测建模」 | 上游 story/proposal 是事实输入，树上不可见即输入缺失。等上游分支合并后再启动第 2/4 步（硬门禁 8） |
