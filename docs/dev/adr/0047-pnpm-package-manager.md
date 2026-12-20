---
title: ADR-0047：包管理器由 npm 切换 pnpm
description: pnpm 12 全局内容寻址 store 硬链接复用依赖,根治多工作树重复安装;lockfile 迁移与 CI/镜像配套
---

# ADR-0047：包管理器由 npm 切换 pnpm

## 状态

已接受(Accepted)(2026-12-17,裁决人:开发者)

## 日期

2026-12-17

## 背景

- 多窗口并行开发(AGENTS.md)下每棵新工作树都零起点执行 `npm ci`:node_modules 不入 git,缓存只省下载、省不了解包与落盘,Windows 单树安装以分钟计,与 AXY-33 起的建树流程叠加为高频成本。
- 各树 `package-lock.json` 绝大多数时候一致(依赖文件按纪律独立分支独立 PR,故事分支通常不动依赖),依赖树在各树间高度可复用。
- pnpm 内容寻址全局 store 对所有项目硬链接复用包文件,新树安装只建链接,秒级完成;同时天然抑制幽灵依赖与跨树并发 install 互踩。
- 核实基准(2026-12-17,pnpm 官方文档):v11 起设置真源收敛进 `pnpm-workspace.yaml`(`package.json#pnpm` 字段不再读取,`.npmrc` 仅保留 auth/registry);`pnpm import` 支持从 package-lock.json 迁移;`packageManager` 字段钉定版本(`pmOnFail` 行为);构建脚本批准收敛为 `allowBuilds`。

## 决策

1. 包管理器采用 **pnpm@12.29.0**,经根 package.json `packageManager` 字段钉定;跨 major 升级先核对上游迁移指南。
2. 工作区与设置真源为 **`pnpm-workspace.yaml`**(packages/*、studybuddyui、website);`package-lock.json` 移除,由 **pnpm-lock.yaml** 接替进入依赖文件纪律清单(独立分支独立 PR)。
3. lockfile 迁移经 `pnpm import` 自 package-lock.json 生成,`pnpm install --frozen-lockfile` 验证;依赖构建脚本批准经 `allowBuilds` 显式收敛,不全局放行。
4. CI 引入 pnpm 唯一经 **pnpm/action-setup**(action 钉完整 SHA);此为 ADR-0018「action 钉完整 SHA」条款的正常执行,非例外豁免。
5. Dockerfile deps 阶段 COPY package.json、pnpm-lock.yaml、pnpm-workspace.yaml 三件套,pnpm 经 `npm i -g pnpm@<钉定版本>` 安装,装依赖 `--frozen-lockfile --ignore-scripts`。
6. 建树依赖安装契约由 `npm ci` 改为 `pnpm install --frozen-lockfile`(worktree-create checklist 同步;new-worktree.sh 输出文案挂账 SKILL 任务另行收口)。

## 备选方案

### npm 保留 + 主树 node_modules 硬链接克隆
- 优点:零选型变更,流程级改造即可落地。
- 缺点:克隆只在主树↔新树间生效,store 复用与 lockfile 校准逻辑自维护;主树重装后孤儿链接需兜底;属流程补丁不根治。
- 否决原因:pnpm 以官方能力覆盖同一诉求且消解幽灵依赖,自维护脚本长期负担更高。

### yarn berry / bun
- 否决原因:相对 pnpm 无增量收益;berry PnP 与 Next standalone/工具链兼容面需额外验证;bun 锁定格式与生态成熟度不足。

## 影响

- 面向开发者的常用命令由 `npm run X` 改为 `pnpm X`(脚本本身不变);AGENTS.md 与 worktree-create checklist 同步。
- CI(ci.yml×2、docs.yml)、Dockerfile 的 npm ci 与 cache 配置同步改造。
- 本机环境:开发者经 Volta 安装 pnpm 12 并清理 node_global 落后 shim(本机操作,不入库)。
