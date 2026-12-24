---
title: "设计决策记录: ITEM-3 CLI 接入"
description: CLI 拉取/提交/软链与 token 认通的设计决策理由
sidebar_position: 3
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

# 设计决策记录: ITEM-3 CLI 接入

> 代码即设计:契约、测试、骨架是设计本体,本文件只记当初为什么这样设计。不复述 story/AC/proposal。

## 1. 设计约束(设计当时)

| # | 约束 | 类别 | 来源 | 失效条件 |
| - | ---- | ---- | ---- | -------- |
| C-01 | 服务端新端点一律走统一接口契约切面,token 变体与 cookie 会话并列,禁止端点自认证 | 业务规则 | proposal A-2/BR-05 | 长期 |
| C-02 | token 明文仅响应一次,服务端只存 SHA-256;一用户一行,生成即覆盖 | 安全 | proposal D-02/D-06/TR-01 | 长期 |
| C-03 | 拉取不得覆盖已改动文件;指纹缺失按已改动保守 | 业务规则 | proposal BR-01/TR-04 | 长期 |
| C-04 | CLI 零新增依赖:node 内置 fetch + fs,纯 JS+JSDoc | 环境 | CLI 落位 A1 裁决(2026-12-24);避免 ADR 选型 | 引入 CLI 构建工具链时 |
| C-05 | 壳化归部署侧;link 在目标含 git 跟踪文件时必须拒绝(壳化前防护) | 存量兼容 | proposal D-04/Boundary-2 | 仓库壳化完成后 |
| C-06 | 不执行迁移,schema 只落盘 | 流程 | product_design 硬门禁 4 | 开发者执行 db:migrate 时 |
| C-07 | 提交逐文件、失败不中断;并发复用既有版本戳语义 | 业务规则 | proposal D-07/BR-02/07 | 长期 |

## 2. 数据流向决策

| 决策 ID | 路径与处置(复用/小改/大改/新建) | 理由 | 依据约束 | 否决的备选与原因 | 落点 |
| ------- | ---------------------------------------- | ---- | -------- | ---------------- | ---- |
| D-01 | pull:CLI → GET /api/sync/pull(Bearer token)→ token 切面 → content 读用例(复用 entry/file 表只读)→ 全量 JSON → CLI 逐文件按基线指纹三态落盘(写/跳过/删)。新建 | 内容实时、无快照滞后;读链全复用既有表 | C-01/C-03 | 复用导出快照(滞后+孤儿);打包下载(解包复杂) | app/api/sync/pull + cli/sync-pull |
| D-02 | commit:CLI → POST /api/sync/commit {dir,name,path,content,version} → 按 (dir,name) 定位 → 复用 saveEntry 写链(版本戳+审计)。新建端点、复用写链 | 逐文件语义对齐 BR-07;并发与审计零重建 | C-07/C-01 | 复用 entries/[id] 端点(其按 id+cookie,CLI 无会话) | app/api/sync/commit + cli/sync-commit |
| D-03 | token 签发:管理端列表页区块 → POST /api/auth/token(会话)→ issueToken 覆盖写 cli_token,明文仅响应一次。新建 | 最小面:无独立设置页 | C-02 | CLI login 换会话(D-02 裁决已否决);独立 settings 页(本期最小面) | app/api/auth/token + 列表页令牌区块 |
| D-04 | link:CLI 本地检测(主树投影+目标无跟踪文件)→ fs.symlink/junction,无网络。新建 | BR-08;Windows junction 兜底 TR-02 | C-05 | 自动进建树脚本(跨门禁脚本,D-05 已否决) | cli/link |
| D-05 | 基线状态:仓库根 `.pm/state.json`(gitignore),逐文件 SHA-256+version+path;全局配置 `~/.studybuddy/.pm/config.json` 分离 | per-repo 状态不进用户全局;指纹缺失按已改动 | C-03 | 指纹存用户目录(跨仓库混淆);比对 git(受壳化影响不可靠) | cli/state + .gitignore |

失败传播终点:token 无效→UNAUTHORIZED→CLI 引导重配(BR-05);输入无效→INVALID_INPUT(字段级);并发冲突→CONCURRENT_CONFLICT→CLI 提示该文件未提交;目标不存在→NOT_FOUND→引导管理端建 entry;服务异常→LOAD_FAILED/SAVE_FAILED;网络失败→CLI 引导重试;落盘失败→跳过列明不中断。

## 3. 模块划分决策

| 决策 ID | 模块与处置(复用/小改/大改/新建) | 理由 | 依据约束 | 否决的备选与原因 | 落点 |
| ------- | ---------------------------------------- | ---- | -------- | ---------------- | ---- |
| D-06 | CLI 模块:apps/pm/cli/(pm.mjs 分发 + config/state/sync-pull/sync-commit/link/guide)。新建 | A1 裁决:零新依赖,node 直跑,vitest 直测 | C-04 | A2 独立包/A3 tsx(新依赖走 ADR,本故事无涉) | apps/pm/cli/ |
| D-07 | cli_token 表并入 auth-schema.ts;issueToken/verifyToken 入 auth 域 usecases | token 属认证域;一域一 schema 文件惯例 | C-02 | 独立 token-schema 文件(破坏一域一文件惯例) | feature/auth/infrastructure/db/auth-schema.ts |
| D-08 | 契约切面新增 withTokenApiContract 变体,既有两变体不动 | 认证通道扩展经统一契约(A-2) | C-01 | 端点内各自校验(旁路,禁) | app/api/contract.ts |
| D-09 | sync 读/写用例落 content 域:listAllActive 入 queries.ts、commitFile 入 service.ts(内部调 saveEntry) | 内容域承载纳管数据读写;写链复用 | C-07 | 新建 sync 域(与 content 域职责重叠) | feature/content/application/usecases/ |
| D-10 | sync wire 契约(zod)入 content validation.ts;commit 请求/拉取响应单一真源 | 域校验单一真源惯例 | C-01 | 端点内联 schema(破坏单一真源) | feature/content/validation.ts |
| D-11 | 前端"CLI 令牌"区块新建组件入列表页 presentation/components;签发请求入既有 requests 层 | 列表页为唯一管理端入口,最小面 | — | 独立 settings 页(超最小面) | feature/content/presentation/components/ |

契约与数据模型变更摘要:新建表 cli_token(userId PK, token_hash, created_at;迁移未执行);新建 zod 契约 syncCommitSchema 与拉取响应类型(指针 feature/content/validation.ts);新建契约变体 withTokenApiContract(指针 app/api/contract.ts);端点壳 sync/pull、sync/commit、auth/token;CLI 模块七文件(指针 apps/pm/cli/)。

## 4. 当时未考虑到的与待确认项

| # | 类别 | 内容 | 当时原因 | 后续处置 |
| - | ---- | ---- | -------- | -------- |
| B-01 | 待确认 | 壳化前 link 的检测规则按"目标目录含 git 跟踪文件即拒绝"实现,壳化后此防护自然失效 | 受 C-05 所限暂定 | 实现期验证检测逻辑;壳化完成后可移除 |
| B-02 | 未考虑到 | 全量拉取在纳管内容增长后的内存占用(一次 JSON 载入) | TR-03 上限原则已声明,数值未定 | 接口测试记录体积基线;超限再立护栏 |
| B-03 | 待确认 | token 随机性与长度(建议 crypto.randomUUID 双段拼接,≥32 字符) | 纯技术默认值 | 「建议,待确认」 |

## 5. 确认记录

| 步骤 | 确认项(大改/新建) | 确认人 | 日期 | 结论 | 备注 |
| ---- | --------------------- | ------ | ---- | ---- | ---- |
| 步骤 1 | D-01~D-05 四条新建链路+四项边界决策 | 海渝 | 2026-12-24 | 确认 | |
| 步骤 2 | D-06~D-11 模块划分+CLI 落位 A1 | 海渝 | 2026-12-24 | 确认 | |

## 6. 后续修订

| 日期 | 修订内容 | 原因 | 关联 |
| ---- | -------- | ---- | ---- |
| 2026-12-24 | PM 连接串改读 PM_DATABASE_URL 单链(独立库 studybuddy_pm_w4),取消 DATABASE_URL 回退;drizzle 迁移日志独立 schema drizzle_pm | 与 web 共库共日志致迁移撞表(建树脚本灌入 web 迁移) | plan 执行记录 |
| 2026-12-24 | getCurrentSession 增可选 request 形参,优先取 request.headers | 接口轨直调无 next/headers request scope;契约语义不变 | plan 执行记录 |
