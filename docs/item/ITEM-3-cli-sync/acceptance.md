---
title: "验收报告: ITEM-3 CLI 接入"
description: AC-1~5 黑盒真实走查判定矩阵与证据
sidebar_position: 5
version: 1.1
status: final
created: 2026-12-25
last_updated: 2026-12-25
owners:
  - 海渝
related:
  - ./story
  - ./proposal
  - ./plan
normative_language: zh-CN
---

# 验收报告: ITEM-3 CLI 接入

> 验收方式:黑盒真实走查(真实运行应用 + 真实 CLI + 真实浏览器);原始证据在本机 `reports/acceptance/ITEM-3/`(gitignored)。验收环境:PM dev(3104,PM 独立库 studybuddy_pm_w4)、管理端账号 acc_accept(UI 注册)、CLI 令牌经列表页区块真实签发。v1.1:缺陷修复后 AC-4/AC-5 重验,结论翻正。

## 判定矩阵

| AC 编号 | AC 摘要 | 结论 | 证据 | 备注 |
| ------- | ------- | ---- | ---- | ---- |
| AC-1 | 全新仓库拉取,文件齐全内容一致 | 通过 | AC1-pull-fresh.txt;`docs/root/验收指南.md` 与 UI 录入内容逐字一致(12 文件全写入) | 临时仓库 node 直跑 CLI,空仓库一次拉齐 |
| AC-2 | 再拉取:未改更新、已改提示且不覆盖 | 通过 | 二次拉取输出:验收指南B 更新至 v2 内容;「跳过(本地已改动,未覆盖) docs/root/验收指南.md」且本地追加行原样保留 | 服务端 B 条目经 UI 改至 v2 后再拉取 |
| AC-3 | 提交后管理软件更新,他人拉取可见 | 通过 | commit 输出「已提交 docs/root/验收指南.md(version 2)」;UI 列表 v2、编辑页内容与提交内容逐字一致;AC3-committed-visible.png | 令牌签发链路证据 AC3-token-issued.png |
| AC-4 | 工作树软链共享主树投影,免重复拉取 | 通过(修复后) | AC4-link-fixed.txt:真实 git worktree 内 link 成功(docs/.agents 软链主树);经链读到主树投影内容;worktree 无 .pm(未重复拉取) | v1 缺陷:mainTreeRoot 用 join 拼接绝对路径,已修 `resolve` 并回归 |
| AC-5 | 无凭证/地址未配置给引导提示而非堆栈 | 通过(修复后) | 移除真实配置后运行 pull:三步引导输出、退出码 1、无堆栈;引导示例命令形态已修正且 config 命令实测可执行 | v1 文案缺陷:`--` 被 pnpm 保留致未知命令,已去 `--` 并回归 |

## 结论

**验收通过**(5/5)。

## 缺陷修复记录(v1 → v1.1)

| # | 缺陷 | 修复 | 回归证据 |
| - | ---- | ---- | -------- |
| 1 | `cli/pm.mjs mainTreeRoot` 用 `join` 拼接 `git rev-parse --git-common-dir` 绝对路径,Windows 下不重置盘符致主树根误判 | `join` → `resolve`(根因:join 语义) | 真实 worktree link 成功 + 单测 44/44 绿 |
| 2 | 引导文案示例 `pnpm --filter pm cli -- config` 中 `--` 被 pnpm 保留报未知命令 | 文案与 USAGE 去 `--` | 引导复验输出 + config 命令实测 |
| 3 | (随带)`cli-sync` 配置缺失靶无环境隔离,读本机真实配置 | 测试内临时移开真实配置,断言语义不变 | 该靶绿,44/44 |

## 走查环境记录

- 服务端:PM dev 3104(root .env 注入,PM_DATABASE_URL=studybuddy_pm_w4);
- 数据:管理端 UI 注册 acc_accept;新建 docs/root「验收指南」「验收指南B」;接口轨残留条目一并在镜像中保持一致;
- CLI:临时仓库(git init,壳化以 .gitignore 模拟)+ 真实 worktree(git worktree add -b);走查后临时环境已清理。
