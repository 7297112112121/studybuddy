---
name: product_story
description: 当出现未经结构化的产品想法时使用,将其澄清为用户故事;体量过大的需求(一句话多个用户目标)也用本技能做循环拆解与依赖排序。输入为模糊想法;用户故事已存在或已结构化时不应触发本技能。
discipline:
  - SDD渐进式披露纪律.md
---

# 用户故事设计（product_story）

## 概述

产品技能组的第一技能，把一个模糊想法澄清为**落盘的用户故事**。故事只含五大组成部分——故事陈述、验收标准、故事点、优先级、完成定义——一页纸以内；范围界定、非目标、领域建模等规范内容由 proposal 承载。

**开始时声明**：「我正在使用 product_story 技能将这个想法转化为用户故事。」

## 何时使用 / 不使用

**使用**：未经结构化的想法——一句话需求、一个痛点、一个功能愿望。

**不使用**：

- 用户故事已存在于 docs/product——直接进入 proposal；
- 纯技术决策（选库、目录结构等）——走 ADR 流程；
- 既有用户故事修订——直接编辑；触及验收标准须同步通知下游 proposal 持有者。

## 硬门禁（HARD-GATE）

1. **用户故事未经人工批准，不得进入开发落地。** proposal 以「已批准的用户故事」为输入前提；未批准状态标记为「草案」。
2. **spike 一次性原型一律不入库。** 澄清期 spike 看完即弃；入库资产由下游承载——proposal 的「原型契约」与 design 期前端骨架（直画 `src/`，proposal 流程不产出原型）。
3. **AXY 编号顺延取号，数据来源 ai-state 分支。** 新故事经 `node scripts/ai-state/replay.mjs next-id AXY` 重放 ai-state 分支事件流取 max+1 编号，技能与 AI 不得复用编号；取号后按流程 5 落盘。
4. **单故事迭代。** 一次只澄清与落盘一个故事；多个独立故事先切割、逐个处理，禁止批量产出。

## 分支衔接

- **前后继**：上游无（流程起点）；下游 proposal。
- **澄清与落盘在主树**：拆分轮次确认后按 ai-state 登记顺序在主树逐个澄清、落盘、提请批准（硬门禁 4 不变），不建工作树；每故事落盘走独立 docs 小 PR——主树建 `docs/story-<slug>` 分支，story.md 与 index.md 行同 PR，合并即进 master。
- **proposal 随故事树**：story 批准后经 worktree-create 建 `feat/AXY-<N>-<slug>` 树；proposal、design、实现共用同一棵树同一分支，proposal 不单独收束。
- **依赖与并行**：story 不受依赖门控；依赖门控压 proposal 侧（启动门建树准入 + product_proposal 硬门禁 8）。

## 流程

> 流程档位、澄清预算与渐进加载按 [SDD渐进式披露纪律](../../rules/SDD渐进式披露纪律.md)（`.agents/rules/`，缺失即停询问开发者）。执行第 N 步才读该步文件及直链必读项，禁止预读后续步骤。

| # | 步骤 | 一句话 | 细则 |
| - | ---- | ------ | ---- |
| 1 | 侦察 | 读 index/相邻故事/intro 盘点既有实现，不重开已决事项；提问与裁决不委派 | [references/steps/step-1.md](references/steps/step-1.md) |
| 2 | 澄清对话 | 先开放题后选项收敛；按澄清预算只收敛故事陈述与验收标准 | [references/steps/step-2.md](references/steps/step-2.md) |
| 3 | 切割判定与循环拆解 | 一故事一目标，业务轴拆分，循环到全部过判据，依依赖定排头故事 | [references/steps/step-3.md](references/steps/step-3.md) |
| 4 | 语言纪律 | 故事只用用户语言，技术词先翻译成用户可感知的界面结果 | [references/steps/step-4.md](references/steps/step-4.md) |
| 5 | 落盘故事 | 顺延取号→建目录落盘 + index.md 登记 | [references/steps/step-5.md](references/steps/step-5.md) |
| 6 | DOR 自检与提请批准 | 逐项核对 DOR + 档位判定，缺口不闭合不提请；批准覆盖当前内容 | [references/steps/step-6.md](references/steps/step-6.md) |

## 反模式对照表

见 [references/anti-patterns.md](references/anti-patterns.md)（按需读）。

## 产出物

- `docs/product/AXY-<N>-<slug>/story.md` — 用户故事（编号顺延取号，数据来源 ai-state 分支）
- `docs/product/index.md` — 用户故事总览表新增一行
- （临时）spike 一次性 HTML — 不入库，看完即弃