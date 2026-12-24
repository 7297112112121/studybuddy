---
title: "实施计划与执行记录: ITEM-1 内容纳管"
description: 自托管管理软件内容纳管的实施计划初稿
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

# 实施计划与执行记录: ITEM-1 内容纳管

> 任务、契约与测试定义不复制,指针指向 design.md D-xx 与代码路径。

## 1. 任务池(场景与契约/测试映射)

| 任务 | 目标(让哪个测试靶由红变绿) | 场景 | 落点 | 测试靶 |
| ---- | ---------------------------- | ---- | ---- | ------ |
| T-01 | 列表读用例:active 过滤+目录过滤+文件计数 | S-01 | src/feature/content/application/usecases/queries.ts listEntries | tests/unit/content-service.test.ts S-01(经 S-03/05 间接) |
| T-02 | 新建写用例:BR-05 校验+初始 file+23505 归一 | S-01/S-02 | service.ts createEntry | content-service.test.ts S-01/S-02 |
| T-03 | 保存写用例:BR-01 版本比对+递增+留痕+冲突臂 | S-03/S-04 | service.ts saveEntry | content-service.test.ts S-03/S-04 |
| T-04 | 删除写用例:BR-02 软删+留痕 | S-05 | service.ts deleteEntry | content-service.test.ts S-05 |
| T-05 | 导出写用例:BR-03 全量快照+失败留旧+留痕 | S-06 | service.ts exportAll | content-service.test.ts S-06 |
| T-06 | 详情读用例:聚合根+files 映射 | (S-01 补链) | queries.ts getEntry | (随接口轨补靶) |
| T-07 | 注册用例:BR-04 上限+唯一冲突归一+凭据落库 | S-07 | src/feature/auth/application/usecases/service.ts registerAccount | tests/unit/auth-service.test.ts S-07 |
| T-08 | 请求层:fetch 组装+信封复验+失败分支 | S-08 | src/feature/content/requests.ts 全函数 | tests/unit/content-requests.test.ts S-08 |
| T-09 | store 切片:loadEntries 编排+错误态 | S-09 | presentation/store/entries-slice.ts | tests/unit/entries-store.test.ts S-09 |
| T-10 | 会话切面实装:better-auth 对接(getCurrentSession/登录会话) | (横切) | src/feature/auth/application/usecases/service.ts + schema 差量核对 | (接口轨补靶) |
| T-11 | 前端组合层实装:列表页(分组/导出/删除确认) | (UI) | presentation/components/ContentListPageClient.tsx | (组件轨补靶) |
| T-12 | 前端组合层实装:编辑页(保存+409 冲突提示覆盖/放弃) | (UI) | presentation/components/EntryEditorClient.tsx | (组件轨补靶) |
| T-13 | 登录页实装:注册/登录表单+上限提示 | (UI) | auth/presentation/components/LoginPageClient.tsx | (组件轨补靶) |
| T-14 | 存量导入脚本(D-07):按原字节导入,幂等重跑 | (初始化) | apps/pm/scripts/import-existing.mjs(待建) | (脚本自校验) |
| T-15 | (app) 布局守卫实装:未登录 redirect /login | (UI) | src/app/(app)/layout.tsx | (组件轨补靶) |

## 2. 波次编排

波次图:W1(横切基座)→ W2(写链三用例并行)→ W3(读链+请求层+store)→ W4(UI 三页并行)→ W5(导入脚本+守卫+收口)

编排依据:T-10(better-auth 会话)是 T-01~T-09 之外所有需要 userId 语义任务的前置;写链三用例(T-02/03/04/05)共享 service.ts 属主文件,波内串行防属主冲突;UI 三页(T-11/12/13)互不依赖可并行。

| 波次 | 任务 | 目标 | 落点 | 测试靶 | 执行方式 |
| ---- | ---- | ---- | ---- | ------ | -------- |
| W1 | T-10 | 会话可取(userId 语义可用) | auth service + schema 差量 | 接口轨补靶 | 主会话 |
| W2 | T-02→T-03→T-04→T-05 | 写链全绿 | content service.ts | content-service.test.ts | 主会话(属主串行) |
| W3 | T-01+T-06+T-08+T-09 | 读链+客户端链全绿 | queries/requests/store | 三个单测靶 | 波内并行 |
| W4 | T-11+T-12+T-13+T-15 | 三页可交互 | presentation components | 组件轨补靶 | 波内并行 |
| W5 | T-07+T-14 | 注册+存量导入+收口验证 | auth service/导入脚本 | auth 靶/脚本自校验 | 主会话 |

### 2.1 计划批准记录

| 版本 | 批准人 | 日期 | 结论 | 修订说明 |
| ---- | ------ | ---- | ---- | -------- |
| 1.0 | 海渝 | 2026-12-24 | 批准 | W1 并入 L-01 接口轨补建与 L-02 better-auth schema 核对;W2 属主串行,W3/W4 异属主并行 |

## 3. 执行记录

| 日期 | 波次/任务 | 事件 | 内容与原因 | 关联 |
| ---- | --------- | ---- | ---------- | ---- |
| 2026-12-24 | W1 | 任务补建 | L-01 接口轨基建落地(vitest.config.endpoint.mts+global-setup+helpers+冒烟靶);迁移 SQL 已生成,接口轨绿验证待开发者 db:migrate | L-01 |
| 2026-12-24 | W2/T-02 | 设计小修正已确认 | S-02 改 schema 层断言:BR-05 归契约切面(zod enum),业务层不复验(校验纪律) | design 6/D-03 |
| 2026-12-24 | W2/T-03 | 契约小修正已确认 | entrySaveInputSchema 增可选 path(AC-3 逐文件保存,doc 缺省 content.md) | design 6/D-09 |
| 2026-12-24 | W4 | 测试基建补差 | 组件轨 include 补 tsx;testing-library 无 globals 需显式 cleanup | — |

## 4. 遗留项

| # | 遗留项 | 类别 | 原因 | 去向 |
| - | ------ | ---- | ---- | ---- |
| L-01 | 接口测试轨(端点直调+真实 PG,vitest.config.endpoint.mts)与 e2e 轨未建 | 主动搁置 | 骨架期只建单测轨;纪律要求真实 PG 由开发者环境承载 | W1 前补建(design 补靶) |
| L-02 | Better Auth 实装 schema 差量核对(better-auth 技能) | 未及处理 | 骨架 schema 为最小形,1.7 字段面未核对 | W1 内 |
| L-03 | shadcn 组件复制(components/ui)与 globals.css @theme 语义 token | 主动搁置 | 骨架期最小 UI;复制须经 shadcn 工具查 registry | W4 内 |
| L-04 | Stryker/Playwright/knip/dpdm 与 CI 接入(apps/pm 进 .github 门控) | 待后续故事 | 单仓 CI 分档清单真源 ci-tiers.json 需开发者裁定分档 | 另立任务 |
| L-05 | worktree 全栈启动适配(run 技能覆盖 apps/pm:端口 3103/独立库 pm) | 待后续故事 | run 技能按 apps/web 编排 | 另立任务或 run 技能优化 |
| L-06 | 初始文件约定(单文件 doc 的约定文件名/多文件包初始集) | 待确认 | 骨架期未定 | W2 T-02 实装时定并登记 |
| L-07 | 导出区目录 env(EXPORT_DIR)与部署 compose 服务位 | 待后续故事 | 部署编排属开发者处置项 | 部署段(故事工作项) |
| L-08 | ADR-0055(技术选型候选 A)正式落盘待审 | 待办 | design 步骤 1 已口头确认,ADR 文档未落 | design 收尾后落盘提请审批 |
| L-09 | 根 .gitignore 是否覆盖 apps/pm 产物(node_modules/.next/.env) | 已核销(2026-12-24) | check-ignore 四项全命中(node_modules/.next/.env/tsbuildinfo) | 无 |
| L-10 | apps/pm/scripts/import-existing.mjs 为存量一次性导入工具,自托管部署导入执行完毕后删除(开发者裁定 2026-12-24) | 待部署段 | 部署灌库尚未执行,删除即无工具可用 | 部署段(故事工作项) |

## 5. 收束记录

| 项目 | 结论 |
| ---- | ---- |
| 计划完成度 | T-01~T-15 全部完成;W1~W5 五波依序收口 |
| 收束验证 | 单测 18/18 绿(S-01~S-15 含冲突臂/失败臂);type-check ✓;biome lint 48 文件无错;dev 冒烟(/ 渲染列表页、/login 200、/api/entries 无会话归一 UNAUTHORIZED) |
| 设计回流/遗留 | 第 3 节三行(两处裁定+接口轨补建);第 4 节 L-01~L-09 更新:L-01 基建已落地(绿验证待迁移)、L-02 已核对、L-03 shadcn/token 未做、L-04 CI 接入待任务、L-06 初始文件约定=content.md、L-08 ADR-0055 待落盘审批、L-09 .gitignore 待核对 |
| 收束日期 | 2026-12-24 |
