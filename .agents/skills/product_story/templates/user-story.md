---
title: <AXY-编号> <特性名>
description: <一句话功能概述>
sidebar_position: <序号，十位递增>
status: draft
depends: []
epic: <主题域 kebab-case，如 auth/calendar/agent>
priority: <P0/P1/P2>
points: <故事点>
---

# 用户故事

| 编号 | AXY-<N> | 优先级 | <P0/P1/P2> | 故事点 | <估值> |
| ---- | ------- | ------ | ---------- | ------ | ------ |

> 编号顺延取号（数据来源 TaskView 任务管理，`node scripts/taskview/numbering.mjs next-id AXY` 取 max+1），技能与 AI 不得复用编号；落盘路径 `docs/product/AXY-<N>-<slug>/story.md`。
>
> frontmatter `status/depends/epic/priority/points` 是 TaskView 故事 graph 的机器真源，经 `node scripts/taskview/mirror-stories.mjs` 投影为依赖边与 `story:*`/`epic:*` 标签；正文改依赖或状态变化（批准/缓办/不做）须同步改 frontmatter 并重跑镜像。

**状态**：草案 → 已批准（YYYY-MM-DD，DOR 自检通过；批准时 frontmatter `status` 同步改 `approved`）

**依赖**：<AXY-<N>（链接）——本故事读取其产出的哪些数据；无则写「无」>

## 故事陈述

**作为** <角色：具体到处境的用户画像>，**我想要** <动作：打开即可完成的事>，**以便** <价值：省掉什么 / 得到什么>。

一句话装不下即两个用户目标，必须拆分（范例见 docs/product/AXY-8-auth/story.md）。

## 验收标准（AC）

每条按「给定 / 当 / 则」表述，描述**界面可观察的结果**而非实现方式，具体到可直接写测试用例；编号供 proposal 的需求条目引用，不得合并或重排既有编号。AC ≤ 6 条；6–8 条须在节首登记豁免理由；> 8 条必拆（切割判据见 product_story 技能）：

1. **给定** <前置状态，含具体数据>；**当** <用户动作>；**则** <界面可观察的结果，含文案与数值>
2. **给定** <边界情形：空态 / 异常 / 并发修改等>；**当** <用户动作>；**则** <可观察的结果>

> 语言纪律：故事陈述与验收标准禁用实现层技术词汇（路由、API、接口、数据库、缓存、组件等），一律改写为用户可感知的界面结果；判定方法见 product_story 技能 SKILL.md 3.5。

## 完成定义（DoD）

通用 DoD（团队级，单一真源）为 product_story 技能 `references/dod.md`（故事落盘在 docs/product/AXY 子目录，无法相对指向技能区，文字提及即可不加链接），此处不复制；本节只登记本故事特有的工作项，无则写「无」。

| 阶段                      | 完成状态               | 验证方式   | 状态      |
| ------------------------- | ---------------------- | ---------- | --------- |
| <所属阶段，如 3 集成验证> | <本故事特有的完成标准> | <怎么验证> | ⬜ 未开始 |
