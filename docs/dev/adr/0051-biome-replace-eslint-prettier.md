---
title: ADR-0051：代码规范采用 Biome（替代 ESLint + Prettier）
description: Biome 2 单工具承担 lint 与格式化，关闭 organizeImports，规则按 eslint-config-next 迁移并记录落差
---

# ADR-0051：代码规范采用 Biome（替代 ESLint + Prettier）

## 状态

已接受（2026-12-23，裁决人：开发者）

## 日期

2026-12-23

## 背景

- ADR-0011 将 Biome 列为观察项；ESLint + Prettier 双工具双配置维护成本高。
- Biome 2.6 覆盖 JS/TS/JSX/TSX/JSON/CSS/Markdown/YAML 的 lint 与格式化，并提供部分 Next 专属规则；开发者裁决 Biome 同时接替 ESLint 与 Prettier。
- 现有 ESLint 基线：`src`、`tests`、`scripts`、`e2e` 0 error、5 条 `no-unused-vars` warning；`tests/` 有禁止相对路径跨入 `src/` 的自定义规则。

## 决策

1. **单工具**：`@biomejs/biome` 2.6.11（精确钉版本）完全替代 ESLint 与 Prettier；删除 `eslint`、`eslint-config-next`、`prettier` 及 `eslint.config.mjs`、`.prettierrc.json`、`.prettierignore`，配置唯一真源为 `biome.json`。
2. **脚本与门禁**：`pnpm lint` 为 `node scripts/check-test-mocks.mjs && biome lint`；`pnpm format` 为 `biome format --write .`；`pnpm format:check` 为 `biome format .`；lint-staged 改为 `biome check --write`；CI 入口不变。
3. **规则集**：使用 `preset: "none"` + 由 `biome migrate eslint --include-inspired` 迁移的规则，保持 ESLint 基线不新增 error；`noUnusedVariables` 为 `warn`。
4. **测试寻址**：`tests/**/*.{ts,tsx}` 以 `style.noRestrictedImports` 的 `**/src/**` 模式禁止相对路径跨入 `src`（`@/` 别名放行）。
5. **格式化**：`biome.json` 按原 `.prettierrc.json` 对齐（space / 2 / lf / 80 / 双引号 / 分号 / 尾逗号 all / 箭头括号 always）；`css.parser.tailwindDirectives` 开启以解析 Tailwind 4 指令；`vcs.useIgnoreFile` 继承 `.gitignore`；排除目录与原 `.prettierignore` 一致，并补充 `.claude`、`.codex`、`.dsh` 等 skills 符号链接。
6. **import 排序**：关闭 `assist.actions.source.organizeImports`，保留编码排版纪律的手工分组与排序约定。
7. **存量指令**：`eslint-disable-next-line` 迁移为 `biome-ignore` 或随规则不存在删除。
8. **ADR 状态**：ADR-0011 标记为被本 ADR 取代。

## 备选方案

### 保留 ESLint + Prettier
- 否决原因：双工具双配置维护成本高；开发者决定迁移。

### Biome 仅替代 ESLint，保留 Prettier
- 否决原因：开发者裁决 Biome 同时接管格式化，减少工具数量。

### Biome 与 ESLint 双 lint 并存
- 否决原因：与「完全替代 ESLint」目标冲突，规则重叠且拖慢检查。

## 未覆盖规则（已接受）

- `@next/next/*` 未实现：`no-assign-module-variable`、`no-css-tags`、`no-duplicate-head`、`no-html-link-for-pages`、`no-location-assign-relative-destination`、`no-page-custom-font`、`no-script-component-in-head`、`no-styled-jsx-in-document`、`no-title-in-document-head`、`no-typos`。
- React Compiler 诊断类规则（`react-hooks/*`）：`config`、`error-boundaries`、`gating`、`globals`、`immutability`、`incompatible-library`、`preserve-manual-memoization`、`purity`、`refs`、`set-state-in-effect`、`set-state-in-render`、`static-components`、`unsupported-syntax`、`use-memo`。
- 其余：`@typescript-eslint/no-unused-expressions`、`import/no-anonymous-default-export`、`react/display-name`、`react/jsx-no-undef`、`react/no-unescaped-entities`、`react/no-deprecated` 等 React 规则未实现。

## 后果

### 正面
- 单工具单配置，lint 与格式化一次执行，CI 与本地速度提升。
- 格式选项与原 Prettier 对齐；导入排序继续由人工维护。

### 负面
- Next 专属与 React Compiler 规则缺失，升级 Next 时不会自动获得对应 lint 规则；补位依赖 TypeScript 类型检查与代码评审。
- Biome formatter 与 Prettier 存在细节差异，迁移提交包含一次全仓格式化变更（ts/tsx、json、md、yml/yaml）。
- Biome 与 ESLint 规则实现差异带来少量新增 warning（不阻断 lint）。

### 风险
- Biome 大版本升级可能带来规则与格式变动：精确钉版本，升级单独成 commit 并先过全仓 `format:check`。
