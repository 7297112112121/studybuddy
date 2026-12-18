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

开发侧设计技能（上游 product_proposal，下游 plan_and_implement）。**代码即设计**：设计以契约、全红测试、后端空骨架与前端骨架承载；允许文档仅两份：《核心实现设计方案》（第 3 步确认后落盘）与《实施计划》（编码收尾删）。8 步按序，前后端不交织，打包门见硬门禁 6。使用：proposal approved 后设计；未批准回 product_proposal，未成故事回 product_story，实现归 plan_and_implement；微调/缺陷修复不在范围。

**开始时声明**：「我正在使用 product_design 技能为 <特性名> 做业务架构设计（代码即设计）。」

## 硬门禁（HARD-GATE）

1. **准入门**：proposal 必须已批准（approved、1.0，`docs/product/AXY-<N>-<slug>/proposal.md`）且可读，否则拦截、不臆造；未决项原样承接不得裁决，回流提出者。
2. **代码即设计**：严禁传统设计文档（UML/设计书/说明）；设计只以代码承载（契约/测试/骨架）；允许文档仅《核心实现设计方案》（第 3 步确认后）与《实施计划》（第 8 步），随第 8 步提交。
3. **只到骨架**：函数壳留空（TODO/抛 NotImplemented 等惯例）；步骤 4–7 严禁业务逻辑；先红后绿，绿归 plan_and_implement。
4. **前后端不交织**：步骤 3–6 完成并经门三（轻量档门二）确认后才进步骤 7；不对调不穿插。
5. **不执行 SQL / 不应用迁移**：schema 增改只落盘，迁移由开发者执行；第 8 步前不提交，第 8 步只提交设计产出与《核心实现设计方案》（《实施计划》除外），推送禁止。
6. **暂停门（打包呈报）**：普通档 4 门：门一（1+2）、门二（3，确认后落盘）、门三（4+5+6 一次呈报）、门四（7+8+提交一次呈报）；轻量档 2 门：门一（1+2+3）、门二（4+5+6+7+8）。门内待澄清按预算打包单轮（≤4 问）；门未过不进下一门。
7. **分支前提**：不在 `feat/AXY-<N>-<slug>` 分支不落盘；未建经 worktree-create 创建（分支可建，提交禁止）。

## 工作流（8 步，严格按序，按步加载）

**顺序与迭代**：1→8 严格按序，门三（轻量档门二）未过禁止步骤 7 前端落盘；驳回时从最小受影响步骤集重跑，未受影响的已确认产出不推翻。

按 [SDD渐进式披露纪律](../../rules/SDD渐进式披露纪律.md)（缺失即停询问开发者）：档位读 proposal `tier`；澄清配额轻量 0、普通 1 次；执行第 N 步才读该步文件与直链必读；轻量档体量门见第 3 步。

| # | 步骤 | 细则 |
| - | ---- | ---- |
| 1 | 功能复述与界面确认 | [step-1](references/steps/step-1.md) |
| 2 | 存量复用与架构盘点（轻量档只扫涉及模块） | [step-2](references/steps/step-2.md) |
| 3 | 核心实现设计方案 | [step-3](references/steps/step-3.md) |
| 4 | 数据建模与契约落盘 | [step-4](references/steps/step-4.md) |
| 5 | 场景表（基本/备选/异常流） | [step-5](references/steps/step-5.md) |
| 6 | 测试用例靶子红 | [step-6](references/steps/step-6.md) |
| 7 | 前端骨架（直画 `src/`） | [step-7](references/steps/step-7.md) |
| 8 | 实施计划落盘与提交 | [step-8](references/steps/step-8.md) |

## 输出物

- 《核心实现设计方案》`docs/dev/AXY-<N>-<slug>/implementation-design.md`（第 3 步确认后落盘，第 8 步提交）
- 契约/DTO、schema、全红测试、空骨架、前端骨架（第 8 步提交）
- 《实施计划》`docs/dev/AXY-<N>-<slug>/implementation-plan.md`（模板 [implementation_plan.md](templates/implementation_plan.md)，临时交接件，编码收尾删除）
- **R-17**：入提交仅跨会话协作件；残留/临时文件清出，门四核对。

## 衔接技能

- 过程依赖：步骤 7 直画 `src/`（`studybuddyui/` 冻结只读），画法遵循 `.agents/rules/` 布局/组件设计方法.md，动效经 motion-design；数据模型先加载 drizzle 技能（1.0 RC）。
- 后置 plan_and_implement；《实施计划》编码收束确认后删除。

反模式见 [references/anti-patterns.md](references/anti-patterns.md)。