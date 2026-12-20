---
name: product_design
description: 当 proposal 已获批准(status approved)、需要进入业务架构设计时使用——核心约束「代码即设计」,以契约代码、全红测试、后端空骨架与前端骨架承载设计,不写传统设计文档。触发语如「按 proposal 开始架构设计」「开始设计」。硬边界——不实现业务逻辑、不执行 SQL 与迁移、不自动推送,proposal 未批准不启动,未决项回流提出者。开发者在任意环节可驳回,技能回到对应步骤迭代。
discipline:
  - 编码排版纪律.md
  - 校验纪律.md
  - 异常处理纪律.md
  - 代码目录.md
  - 单元测试纪律.md
  - 接口测试纪律.md
  - SDD渐进式披露纪律.md
---

# 业务架构设计（product_design）

## 概述

开发侧设计技能（上游 product_proposal，下游 plan_and_implement）。**代码即设计**：设计以契约、全红测试、空骨架与前端骨架承载；不落任何设计文档（《核心实现设计方案》《实施计划》均已取消）。4 步按序：设计数据流向 → 设计模块划分 → 编写测试用例红靶（场景法） → 制定实现计划；仅步骤 1、2 的「大改 / 新建」设暂停门，其余一律无门禁。使用：proposal approved 后设计；未批准回 product_proposal，未成故事回 product_story，实现归 plan_and_implement；微调/缺陷修复不在范围。

**开始时声明**：「我正在使用 product_design 技能为 <特性名> 做业务架构设计（代码即设计）。」

## 硬门禁（HARD-GATE）

1. **准入门**：proposal 必须已批准（approved、1.0，`docs/product/AXY-<N>-<slug>/proposal.md`）且可读，否则拦截、不臆造；未决项原样承接不得裁决，回流提出者。
2. **代码即设计**：严禁传统设计文档（UML/设计书/说明），不落《核心实现设计方案》《实施计划》；设计只以代码承载（契约/测试/骨架），实现计划仅对话呈报。
3. **只到骨架**：函数壳留空（TODO/抛 NotImplemented 等惯例）；严禁业务逻辑；先红后绿，绿归 plan_and_implement。
4. **不执行 SQL / 不应用迁移**：schema 增改只落盘，迁移由开发者执行。
5. **不提交、不推送**：设计产出留在工作区未提交，提交 / PR 收束归开发者与 worktree-pr。
6. **唯一暂停门**：仅步骤 1、2 在处置为「大改 / 新建」时呈报开发者确认，确认后才进下一步；「复用 / 小改」与步骤 3、4 无门禁直接推进。
7. **分支前提**：不在 `feat/AXY-<N>-<slug>` 分支不落盘；未建经 worktree-create 创建。

## 工作流（4 步，严格按序，按步加载）

**顺序与迭代**：1→4 严格按序；驳回时从最小受影响步骤集重跑，未受影响的已确认产出不推翻。

按 [SDD渐进式披露纪律](../../rules/SDD渐进式披露纪律.md)（缺失即停询问开发者）：档位读 proposal `tier`；澄清配额轻量 0、普通 1 次；执行第 N 步才读该步文件与直链必读；轻量档只扫涉及模块。

| # | 步骤 | 门禁 | 细则 |
| - | ---- | ---- | ---- |
| 1 | 设计数据流向 | 复用/小改无；大改/新建呈报确认 | [step-1](references/steps/step-1.md) |
| 2 | 设计模块划分 | 复用/小改无；大改/新建呈报确认 | [step-2](references/steps/step-2.md) |
| 3 | 编写测试用例红靶（场景法） | 无 | [step-3](references/steps/step-3.md) |
| 4 | 制定实现计划 | 无 | [step-4](references/steps/step-4.md) |

## 输出物

- 契约 / DTO、schema、全红测试、空骨架、前端骨架（落盘，未提交）
- 对话产出（不落盘）：【数据流向设计】【模块划分设计】【测试与全红确认】【实现计划】
- 不落任何设计文档；不提交、不推送

## 衔接技能

- 过程依赖：步骤 3 前端骨架直画 `src/`（`studybuddyui/` 冻结只读），画法遵循 `.agents/rules/` 布局/组件设计方法.md，动效经 motion-design；数据模型先加载 drizzle 技能（1.0 RC）。
- 后置 plan_and_implement：承接对话【实现计划】作为任务池。

反模式见 [references/anti-patterns.md](references/anti-patterns.md)。