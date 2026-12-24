---
title: "实施计划与执行记录: ITEM-3 CLI 接入"
description: CLI 拉取/提交/软链/token 的任务池与执行记录
sidebar_position: 4
version: 1.0
status: approved
based_on_proposal: 1.0
based_on_design: 0.1
created: 2026-12-24
last_updated: 2026-12-24
owners:
  - 海渝
related:
  - ./story
  - ./proposal
  - ./design
normative_language: zh-CN
---

# 实施计划与执行记录: ITEM-3 CLI 接入

> 任务、契约与测试定义不复制,指针指向 design.md D-xx 与代码路径。

## 1. 任务池(场景与契约/测试映射)

| 任务 | 目标(让哪个测试靶由红变绿) | 场景 | 落点 | 测试靶 |
| ---- | ---------------------------- | ---- | ---- | ------ |
| T-01 | issueToken/verifyToken 实装(随机令牌+SHA-256 覆盖落库+EV-01 审计) | S-13/S-15 | feature/auth/application/usecases/service.ts | tests/unit/token-service.test.ts |
| T-02 | listAllActive 实装(active 全量聚合+files 组装) | S-01/S-22 | feature/content/application/usecases/queries.ts | tests/unit/sync-service.test.ts + tests/endpoint/sync-pull.test.ts |
| T-03 | commitFile 实装((dir,name) 定位→saveEntry 转发) | S-08~S-10 | feature/content/application/usecases/service.ts | tests/unit/sync-service.test.ts + tests/endpoint/sync-commit.test.ts |
| T-04 | CLI config/guide/main 分发与引导链(未配置/未授权出引导不堆栈) | S-05/S-06 | cli/config.mjs + cli/guide.mjs + cli/pm.mjs | tests/unit/cli-sync.test.ts |
| T-05 | CLI state/fingerprint 实装(空态/SHA-256) | S-19/S-20 | cli/state.mjs | tests/unit/cli-sync.test.ts |
| T-06 | CLI pull 编排(decideAction 四分支+端点调用+基线刷新 BR-06) | S-01~S-04/S-07 | cli/sync-pull.mjs | tests/unit/cli-sync.test.ts |
| T-07 | CLI commit 编排(selectChangedFiles+逐文件不中断 BR-07+成功刷指纹) | S-12 | cli/sync-commit.mjs | tests/unit/cli-sync.test.ts |
| T-08 | CLI link(投影存在检测/目标干净检测/junction 建链 BR-08) | S-16~S-18 | cli/link.mjs | tests/unit/cli-sync.test.ts |
| T-09 | 端点接通验证:token 切面 Bearer 链路+错误码信封(接口轨,迁移后运行) | S-06/S-08/S-11/S-14/S-22 | app/api/contract.ts + 三端点壳 | tests/endpoint/(auth-token/sync-pull/sync-commit) |
| T-10 | 前端 CliTokenSection 实装(签发+一次性明文展示+错误分支)+列表页接入 | S-13(UI 面) | feature/content/presentation/components/CliTokenSection.tsx | 验收走查(组件测试随实装引 jsdom 轨) |

场景表:S-01 基本流(pull 全量落盘);S-02~S-04 拉取三态分支;S-05/S-06/S-07 引导与异常;S-08~S-12 提交主备流;S-13~S-15 令牌;S-16~S-18 软链;S-19~S-22 指纹与投影。八项检查清单覆盖:权限(S-06/S-14)、参数校验(S-11)、业务状态约束(S-02~S-04/S-09)、唯一冲突(不适用——cli_token userId 主键覆盖写即 D-06 语义,S-13 断言)、下游依赖异常(S-07)、并发(S-09)、重复提交(S-13 覆盖式重签发)、目标数据不存在(S-10/S-17)。

## 2. 波次编排

| 波次 | 任务 | 目标 | 落点 | 测试靶 | 执行方式 |
| ---- | ---- | ---- | ---- | ------ | -------- |
| W1 | T-01 | issueToken/verifyToken 实装 | feature/auth/application/usecases/service.ts | token-service 4 靶 | 主会话 |
| W1 | T-02 | listAllActive 实装 | feature/content/application/usecases/queries.ts | sync-service S-01 | 主会话 |
| W1 | T-03 | commitFile 实装 | feature/content/application/usecases/service.ts | sync-service S-08~S-10 | 主会话 |
| W1 附 | 迁移 SQL 生成 | cli_token 表迁移文件 | apps/pm/src/db/migrations | —(不执行) | 主会话 |
| W2 | T-04 | CLI config/guide/main 分发与引导链 | cli/config.mjs + cli/guide.mjs + cli/pm.mjs | cli-sync 引导/配置 3 靶 | 主会话 |
| W2 | T-05 | CLI state/fingerprint | cli/state.mjs | cli-sync 指纹 2 靶 | 主会话(接 T-04) |
| W2 | T-06 | CLI pull 编排 | cli/sync-pull.mjs | cli-sync 决策 5 靶 | 主会话(依赖 T-05) |
| W2 | T-07 | CLI commit 编排 | cli/sync-commit.mjs | cli-sync 改动集 2 靶 | 主会话(依赖 T-05) |
| W2 | T-08 | CLI link | cli/link.mjs | (S-16~18 单测随实装补齐入 cli-sync) | 主会话 |
| W3 | T-09 | 接口轨绿验证 | 前置:开发者 db:migrate | endpoint 三文件 | 主会话(迁移门控) |
| W3 | T-10 | 前端 CliTokenSection 实装+列表页接入 | CliTokenSection.tsx + ContentListPageClient | 验收走查 | 主会话 |

波次图:W1(三项并行可行,主会话顺序执行)→ W2(五任务串行)→ W3(T-09 迁移门控 ∥ T-10)

编排依据:W1 三任务落点互不相交(auth service/queries/service)、无接口依赖、无 schema 冲突,满足并行三判据,因任务小由主会话顺序执行以收敛输出;W2 五任务共享测试靶 tests/unit/cli-sync.test.ts → 同一执行者串行(硬门禁 4 共享落点规则),且 T-06/T-07 接口依赖 T-05 的 state 模块;T-09 硬门控于开发者执行迁移(设计硬门禁 4),T-10 落点独立可提前但归 W3 收口简化。

### 2.1 计划批准记录

| 版本 | 批准人 | 日期 | 结论 | 修订说明 |
| ---- | ------ | ---- | ---- | -------- |
| 1.0 | 海渝 | 2026-12-24 | 批准 | token 长度默认 ≥32 字符(L-04 建议随实现生效) |

## 3. 执行记录

> 实现期登记偏离;当前无。

## 4. 遗留项

| # | 遗留项 | 类别 | 原因 | 去向 |
| - | ------ | ---- | ---- | ---- |
| L-01 | 接口轨(T-09)真依赖运行需先执行迁移(硬门禁 4:迁移归开发者) | 待开发者 | 设计期不执行 SQL | 开发者 db:migrate 后接口轨绿验证 |
| L-02 | e2e 轨(真实 CLI→服务全链路 AC-1~5) | 待后续 | 验收阶段承载 | product_acceptance |
| L-03 | 体积基线数值记录(B-02) | 待确认 | 实现期接口轨记录 | T-09 运行时记录 |
| L-04 | token 长度/随机性确认(B-03:建议 ≥32 字符) | 建议待确认 | 纯技术默认值 | 开发者随实现批准 |
| L-05 | 壳化后 link 检测规则简化(B-01) | 待后续故事 | 壳化未发生 | 壳化落地时 |
| L-06 | soft 链自动化进建树脚本 | 延后(proposal D-05) | 跨门禁脚本 | 后续版本 |

## 5. 收束记录

| 项目 | 结论 |
| ---- | ---- |
| 计划完成度 | 待实现 |
| 收口验证 | 待实现 |
| 设计回流/遗留 | 见第 3、4 节 |
| 收束日期 | 待收束 |
