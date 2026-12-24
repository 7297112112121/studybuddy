---
title: "设计决策记录: ITEM-2 编号分发"
description: 编号域新建的设计约束、数据流向与模块划分决策理由
sidebar_position: 22
version: 0.1
status: draft
based_on_proposal: 1.0
created: 2026-12-24
last_updated: 2026-12-24
owners:
  - 海渝
related:
  - ./story
  - ./proposal
normative_language: zh-CN
---

# 设计决策记录: ITEM-2 编号分发

> 定位:代码即设计——契约、测试、骨架是设计本体。本文件只记「当初为什么这样设计」,不描述代码可读出的结构,不复述 story/AC/proposal。

## 1. 设计约束(设计当时)

| # | 约束 | 类别 | 来源 | 失效条件 |
| - | ---- | ---- | ---- | -------- |
| C-01 | 复用 apps/pm 既有栈与分层,不引新依赖 | 环境 | proposal D-06 | 长期 |
| C-02 | 取号原子性=事务 + FOR UPDATE 行锁(方案 B),无重试循环 | 业务规则 | 开发者裁决 2026-12-24(步骤 1 门) | 并发模型重构时 |
| C-03 | 全部类型可软删,占用记录保留;软删前缀禁复用 | 业务规则 | proposal D-04/D-07 | 长期 |
| C-04 | 内置 user/admin/item 以幂等种子 SQL 预置,应用代码不做预置写入 | 业务规则 | 开发者裁决 2026-12-24(步骤 1 门) | 预置方式变更另议 |
| C-05 | 编号唯一约束兜底(type_id+number 唯一索引),行锁为第一道防线 | 业务规则 | proposal BR-01/BR-02 | 长期 |
| C-06 | 账号 ≤3 人同权限,不做分级 | 环境 | proposal 1.4/ITEM-1 D-05 | 长期 |

## 2. 数据流向决策

| 决策 ID | 路径与处置 | 理由 | 依据约束 | 否决的备选与原因 | 落点 |
| ------- | ---------- | ---- | -------- | ---------------- | ---- |
| D-01 | 类型列表读:/numbering → GET /api/numbering/types → numbering_type(active 过滤)→ 视图;新建 | 无既有承载,apps/pm 无编号域 | C-01 | 复用 content 域表——语义不同域,聚合边界混乱 | feature/numbering |
| D-02 | 取号写:POST /api/numbering/types/[id]/issue → 事务内 FOR UPDATE 锁类型行 → 算 max(已发,基线)+1 → 插 issued_number → 回显;新建 | AC-3 并发不撞;方案 B 开发者裁决,行锁串行化无重试 | C-02/C-05 | 方案 A(唯一约束兜底+重试一次)被否——开发者选行锁确定性 | service issueNumber |
| D-03 | 新增类型:POST /api/numbering/types → 唯一性查库(含软删,C-03)→ insert;新建 | BR-03 格式走契约切面 zod,唯一性属业务层 | C-03 | 23505 折算 INVALID_INPUT(ITEM-1 nameTaken 式)——改为独立域码 409,语义更准 | service createNumberingType |
| D-04 | 删除类型:DELETE /api/numbering/types/[id] → status=deleted;新建 | 全类型可软删,占用记录保留只读 | C-03 | 物理删除/禁删已发编号类型——均已废止(D-04) | service deleteNumberingType |
| D-05 | 占用列表读:GET /api/numbering/types/[id]/issued → issued_number;新建 | AC-4 占用状态展示 | C-01 | — | queries listIssuedNumbers |
| D-06 | 基线录入:PUT /api/numbering/types/[id] → BR-06 只增不减 → update baselineMax;新建 | AC-6 顺延起点 | C-01 | 基线入种子——基线是运营数据非预置数据 | service updateNumberingBaseline |
| D-07 | 契约切面/表 barrel/导航布局:小改 | NumberingErrorCode 并入 ContractErrorCode 与 ERROR_STATUS 合并点,新增码未补状态编译报错 | C-01 | 各域独立切面——重复造轮子 | api/contract.ts、db/schema.ts、(app)/layout.tsx |

失败传播终点:格式/非负整数校验失败 → 契约切面 INVALID_INPUT+fieldErrors → 表单提示;业务冲突(前缀重名/基线回缩/取号冲突)→ NUMBERING_ERROR 域码 409 → 页面错误提示;类型不存在或已软删 → API_ERROR.NOT_FOUND;未登录 → UNAUTHORIZED → 守卫跳登录;db 异常 → 按方向兜底 SAVE_FAILED/LOAD_FAILED。

## 3. 模块划分决策

| 决策 ID | 模块与处置 | 理由 | 依据约束 | 否决的备选与原因 | 落点 |
| ------- | ---------- | ---- | -------- | ---------------- | ---- |
| D-08 | numbering 域全套:新建,分层与 content 同构(validation/error/requests/usecases/db/presentation/barrel) | 同构分层降低心智与评审成本 | C-01 | 独立编号服务——1-3 人自托管过重(proposal 5.1) | src/feature/numbering/ |
| D-09 | numbering_type/issued_number 两表:新建 | D-01~D-06 落点;type_key 全库唯一含软删,issued(type_id,number) 唯一 | C-03/C-05 | 单表 max 方案——占用留痕与唯一约束兜底缺失 | infrastructure/db/numbering-schema.ts |
| D-10 | API 端点组:新建四路由文件 | 集合/单条/取号/占用读各一组,与 content 端点族形态一致 | C-01 | — | src/app/api/numbering/ |
| D-11 | 页面薄壳+NumberingPageClient:新建(instant=false) | 客户端组合层形态对齐 /(app) 根页 | C-01 | — | src/app/(app)/numbering/page.tsx |
| D-12 | (app)/layout.tsx 加导航链接:小改 | 既有布局无导航,内容/编号两入口并列 | C-01 | — | (app)/layout.tsx |

契约与数据模型变更摘要:新建表 numbering_type/issued_number(见 D-09);新建错误码 NUMBERING_ERROR(TYPE_KEY_TAKEN/BASELINE_SHRINK/ISSUE_CONFLICT,409);新建 wire 契约 numberingTypeCreateInputSchema/numberingBaselineUpdateInputSchema/NumberingTypeView/IssuedNumberView/IssueNumberResult;db/schema.ts barrel 增 export。指针见各落点文件。

## 4. 当时未考虑到的与待确认项

| # | 类别 | 内容 | 当时原因 | 后续处置 |
| - | ---- | ---- | -------- | -------- |
| B-01 | 待确认 | issued_number.typeId 外键 onDelete 缺省(no action)——软删永不物理删,级联无场景;若未来加物理清理需显式定策略 | 软删裁决使物理删除无入口 | 待定 |
| B-02 | 待确认 | 类型列表是否需展示「最大已发号」列(占用列表已含逐号) | 展示密度取舍未问提出者 | 实现期决定,默认不展示 |
| B-03 | 待确认 | 种子 SQL 执行时机并入部署/run 步骤的具体挂点 | 归 L-05 run 技能适配遗留 | 部署故事处理 |

## 5. 确认记录

| 步骤 | 确认项(大改/新建) | 确认人 | 日期 | 结论 | 备注 |
| ---- | --------------------- | ------ | ---- | ---- | ---- |
| 步骤 1 | D-01~D-06 新建两表六链路 + 内置种子 SQL 预置 | 海渝 | 2026-12-24 | 确认 | |
| 步骤 1 | 取号原子性方案(呈报 A/B) | 海渝 | 2026-12-24 | 选方案 B | 事务+FOR UPDATE |
| 步骤 2 | D-08~D-12 模块划分 | 海渝 | 2026-12-24 | 确认 | |
