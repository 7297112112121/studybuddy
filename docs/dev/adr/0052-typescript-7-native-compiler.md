---
title: ADR-0052：TypeScript 升级至 7.1（原生编译器）
description: 根应用与 studybuddyui 升级 TypeScript 7.1.2；website 文档站保持 6.x
---

# ADR-0052：TypeScript 升级至 7.1（原生编译器）

## 状态

已接受（2026-12-23，裁决人：开发者）

## 日期

2026-12-23

## 背景

- TypeScript 7 为 Go 原生编译器（Project Corsa），类型检查与语言服务显著提速；7.1.2 为当前稳定版。
- TS 7 不再提供旧版 `ts.*` JavaScript API，依赖 TS API 的 `typescript-eslint` 无法直接升级；ADR-0051 以 Biome 替代 ESLint + Prettier 后该阻塞消除。
- TS 6.0.3 已对齐 TS 7 行为基线，根 `tsconfig.json` 无 TS 7 移除项。
- Next.js 16.5.3 通过默认启用的 `useTypeScriptCli` 走项目本地 `tsc` CLI，支持 TypeScript 7。

## 决策

1. **升级范围**：根应用与 `studybuddyui` 的 `typescript` 精确钉 `7.1.2`；`website`（Docusaurus 3.10.2，tsconfig 含已移除的 `baseUrl`/`ignoreDeprecations`）保持 `~6.0.2`，暂不升级。
2. **工具链**：不安装 TS 6 兼容别名；Biome 不依赖 TypeScript 编译器 API，继续承担 lint 与格式化。
3. **构建与类型检查**：沿用 `next typegen && tsc --noEmit` 与 Next 默认 CLI 类型检查，不修改 `next.config.ts` 与根 `tsconfig.json`。
4. **验证**：升级后通过 `pnpm type-check`、`pnpm format:check`、`pnpm lint`、`pnpm build`、`pnpm --filter @studybuddy/ui-draft build`、`pnpm lint:unused`、`pnpm lint:circular` 与 CI 门禁。
5. **编辑器**：工作区推荐扩展 `TypeScriptTeam.native-preview`（TypeScript 7），并通过 `.vscode/settings.json` 启用 `js/ts.experimental.useTsgo` 与本地 `js/ts.tsdk.path`，协作者打开工作区即复用 TS 7 语言服务。

## 备选方案

### 升级并使用 TS 6 兼容别名（`@typescript/typescript6`）
- 否决原因：Biome 替代 ESLint 后已无消费旧 TS API 的工具，无需维护双版本。

### 一并升级 website
- 否决原因：Docusaurus 3.10.2 未声明 TS 7 支持，且其 tsconfig 仍使用 TS 7 已移除选项，需先改造文档站配置。

### 维持 TypeScript 6.0.3
- 否决原因：放弃原生编译器性能收益；阻塞条件已解除。

## 后果

### 正面
- 类型检查与编辑器语言服务提速，CI 类型检查阶段缩短。
- 与 Next.js 16.5.3 的 TS 7 CLI 支持对齐，无兼容别名负担。

### 负面
- Next 构建期类型检查输出改为原生 `tsc` 诊断，不再提供 Next 专属错误改写与代码框。
- TS 7 原生语言服务不加载 JS `tsserver` 插件，`tsconfig.json` 的 `next` 插件仅在编辑器内提示上失效，构建期类型检查与 Biome lint 兜底。
- `website` 与根工作区存在 TypeScript 版本分叉，文档站升级需单独排期。

### 风险
- TS 7 类型推断/联合顺序差异可能暴露少量新诊断：升级后以完整类型检查与 CI 兜底修复。
- Biome 语法基线为 TypeScript 5.9 / ES2024：引入更新语法前需确认 Biome 解析支持。
- 大版本升级回滚直接 revert 依赖与锁文件提交，并清理 `.tsbuildinfo` 与 `.next/types` 缓存。
