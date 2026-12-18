---
name: product_proposal
description: 将已批准的用户故事转化为经评审批准的 SDD proposal,批准后触发 /product_design。触发条件——用户要求编写/评审/批准 product proposal,或提供 story 要求进入 proposal 阶段。用户故事尚不存在或未经结构化时用 product_story,不应触发本技能。
discipline:
  - SDD渐进式披露纪律.md
---

# 产品提案（product_proposal）

**开始时声明**：「我正在使用 product_proposal 技能将该用户故事转化为 proposal。」

## 概述

产品侧第二技能（上游 product_story，下游 product_design）。把已批准故事转化为**经评审、经批准的 proposal**——需求规范文档（现状/范围/业务建模/可行性/质量属性/测试策略/审批）。**硬边界：不写详细前后端架构设计**（DDL、签名、组件树、布局骨架归衔接技能）。使用：编写/评审/批准 proposal 或提供 story 进入；未结构化归 product_story，已批准落地归 product_design，纯技术决策走 ADR，业务实现与测试归 plan_and_implement。

## 硬门禁（HARD-GATE）

1. **输入缺失不臆造。** story、验收标准、约束、相关文档任一缺失列待澄清（附录 1）向提出者求证；story 外需求禁止添加。
2. **事实与决策分开。** 第 2 步只写事实，第 3 步只写决策，禁止混写。
3. **草稿未经评审不得批准。** 须经 pending_review 后由**指定审批人**批准并记录（审批人/日期/结论）；禁止无记录放行与「用户批准」名义绕过。
4. **状态与版本规则。** status 仅 draft/pending_review/approved/rejected/superseded；version 0.x 起草、批准升 1.0、批准后修订按 SemVer；规则仅承载于本技能。
5. **不越界。** 第 1 步不出可行性结论；第 3 步只做范围决策；第 5 步只做技术可行性；安全（注入/越权/审计）统一放第 6 步；历史基线/事故只在第 2 步查一次。
6. **禁止复制模板空章节。** 无内容写「不适用/无」+ 理由；禁止对「不做/延后」项做可行性或质量分析。
7. **单 proposal 迭代。** 一次只处理一个故事的一个 proposal，禁止批量产出。
8. **依赖门控。** deps_declared 上游未准出（exited）时不得启动第 2 步复查与第 4 步建模——真源 ai-state 事件流（`replay.mjs ready` 核对；story「依赖」仅复述），上游不可见即输入缺失（同门禁 1）；第 1 步可先行。

## 工作流（9 步，按顺序执行，按步加载）

裁剪只裁步骤深度、不裁步骤；模板主文 1–4 节 + 附录 1–7 节固定，条件节（附录 5.2、第 7 节）无内容整节省略，其余不可删，不适用写「不适用/无」+ 理由；story.md 为真源，复述与 AC 原文不复制；「不做/延后」项不进第 4–7 步。

按 [SDD渐进式披露纪律](../../rules/SDD渐进式披露纪律.md)（`.agents/rules/`，缺失即停询问开发者）：第 1 步复核档位写入 frontmatter `tier`；澄清配额 1 次；执行第 N 步才读该步文件与直链必读项；轻量档体量门见第 8 步。

| # | 步骤 | 细则 |
| - | ---- | ---- |
| 1 | 输入校验与故事复述澄清（含档位复核） | [step-1](references/steps/step-1.md) |
| 2 | 现状与影响面复查（只写事实） | [step-2](references/steps/step-2.md) |
| 3 | 范围决策（只写决策） | [step-3](references/steps/step-3.md) |
| 4 | 业务建模（最小五项） | [step-4](references/steps/step-4.md) |
| 5 | 方案与技术可行性 | [step-5](references/steps/step-5.md) |
| 6 | 质量属性评估（六维度 + 安全） | [step-6](references/steps/step-6.md) |
| 7 | 验收标准与测试策略（单一映射表） | [step-7](references/steps/step-7.md) |
| 8 | 编写 proposal 草稿并自检（两段式，0.x/draft） | [step-8](references/steps/step-8.md) |
| 9 | 评审修订与批准正式化（1.0/approved） | [step-9](references/steps/step-9.md) |

## 分支衔接

- 上下游：product_story → product_design。
- 随故事树 `feat/AXY-<N>-<slug>`（目录 `docs/product/AXY-<N>-<slug>/`）编写、评审、批准；不单独收束，随故事分支经 worktree-pr 合并。
- 依赖门控：上游未准出时第 2、4 步不得启动（`replay.mjs ready`，硬门禁 8）；兄弟分支可并行，合并顺序按 ai-state 登记。

## 输出物

- `docs/product/AXY-<N>-<slug>/proposal.md` + `proposal-appendix.md`（模板 [proposal.md](templates/proposal.md) / [proposal-appendix.md](templates/proposal-appendix.md)）
- 交接清单：业务约束/质量目标/风险清单/未决项 + 档位

## 衔接技能

批准（approved、1.0）后触发 `/product_design`；交接与触发条件见 [step-9](references/steps/step-9.md)「衔接技能触发条件」。rejected 修订后从第 8 步重入；superseded 不触发。

反模式见 [references/anti-patterns.md](references/anti-patterns.md)。