---
title: ADR-0012：单元测试采用 Vitest
description: Vitest + Testing Library 承担单元与组件测试；覆盖率 v8 provider；变异测试 StrykerJS；异步服务端组件留给 E2E
---

# ADR-0012：单元测试采用 Vitest

## 状态

已接受（2026-12-21 合并 ADR-0036：单元测试覆盖率采用 Vitest v8 provider、ADR-0037：变异测试采用 StrykerJS；变异 job 位置与触发经 ADR-0018 修订）

## 日期

2026-11-12（2026-11-28 覆盖率与变异测试；2026-12-21 合并 ADR-0036、ADR-0037）

## 背景

- 产品核心逻辑（动态任务调度、计划调整算法、情绪记录统计）是纯函数密集型，单元测试收益高。
- Next.js 官方测试指南将 Vitest + React Testing Library 作为单元测试推荐方案，并明确标注：**Vitest 目前不支持异步 Server Components 的单测**，此类场景建议用 E2E 覆盖。
- Turbopack 时代，Jest 的 ESM/TS/JSX 转换配置摩擦明显大于 Vitest。
- 仓库尚未安装任何测试框架。
- TDD 复跑单测只有 pass/fail，无覆盖率产物；接口测试轨与 E2E 不在覆盖率范围。
- 覆盖率证明「代码被执行」不证明「断言有裁判力」，断言强度需变异测试独立度量。

## 决策

采用 Vitest + @testing-library/react + jsdom 承担单元与组件测试；配置 vite-tsconfig-paths 共享 `@/*` 别名。测试分层：

1. 纯函数（调度、计划算法）：全覆盖；
2. 逻辑层数据层（ADR-0033）：以测试容器 PostgreSQL（或事务回滚模式）驱动真实查询；
3. 客户端组件：RTL 交互断言；
4. 异步服务端组件与端到端链路：不在本 ADR 范围，由 E2E 补位（见 ADR-0017）。

覆盖率与变异测试（原 ADR-0036、ADR-0037）：

5. 覆盖率：新增 `@vitest/coverage-v8`，与 vitest 钉同（5.1.0）；分母 `src/**` 减白名单（migrations、shadcn ui、`*.d.ts`），仅单测轨；本地 `npm run test:report` 出 text 摘要与 HTML，gitignored；CI 单测步骤带 `--coverage.reportOnFailure`，覆盖率四指标、用例结果与失败清单写进 job summary，不设门禁，渲染故障不反转结论；指标仅在 Job Summary 呈现，不外发；
6. 变异测试：新增 `@stryker-mutator/core` + `@stryker-mutator/vitest-runner`，两包版本互钉；`stryker.config.json` 设 testRunner vitest、coverageAnalysis `perTest`、门禁经 thresholds.break；报告为 clear-text 摘要 + json 进 job summary，数据不外发，HTML 仅本地临时，gitignored 不归档；本地入口 `npm run test:mutation`；CI 独立 job，不与单测 job 合并（job 位置与触发经 ADR-0018 修订：迁至 `mutation.yml`）。

## 备选方案

### Jest
- 优点：生态最老牌，资料最多。
- 缺点：ESM/TS/JSX 转换配置繁琐，速度慢；对 React 19 与新语法的适配节奏偏慢。
- 否决原因：同为官方推荐时，Vitest 在速度与配置成本上全面占优。

### Node 内置 test runner
- 优点：零依赖。
- 缺点：无组件测试生态（RTL 集成、快照、mock 生态）。
- 否决原因：覆盖不了组件测试需求。

### Storybook interaction tests
- 定位：组件视觉与交互的补充手段，不能替代逻辑单测，不进入本次选型对比。

### @vitest/coverage-istanbul
- 优点：源码插桩，指标细。
- 缺点：运行更慢、依赖更重。
- 否决原因：v8 原生采集零配置。

### 第三方覆盖率平台
- 优点：趋势面板。
- 否决原因：数据外发与顶层规则冲突。

### 仅统计被测文件
- 优点：零白名单维护。
- 否决原因：分母不含未触达文件。

### 自研变异引擎
- 优点：零新依赖。
- 否决原因：AST 变异算子与增量调度工程量远超需求。

### 非 TS 生态变异工具
- 否决原因：与 vitest/TS 工具链不通。

## 后果

### 正面
- Vite 生态的原生 ESM 与速度，watch 反馈快，与 TS strict 配置直通。
- 测试分层策略与官方对 RSC 的已知限制对齐，不会在 jsdom 里硬测服务端组件。
- 复跑即得覆盖率报告；恒真断言、缺失断言在变异杀死率上显形。

### 负面
- 双构建体系（应用 Turbopack / 测试 Vite）存在解析行为漂移的窗口。
- RSC 语义无法在 jsdom 中复现，覆盖盲区必须靠 E2E 补齐。
- 覆盖率分母含 E2E 范围代码，数值偏低，不可与全栈混读；白名单需随目录维护。
- 变异运行慢，需独立 CI job；Stryker 与 vitest 版本强耦合，升级需核对兼容矩阵；Windows 沙箱复制失败经 ignorePatterns 收窄规避。

### 风险
- mock `next/*` 模块（navigation、cache 等）的样板会随 Next 升级需要维护：集中在 `tests/mocks` 管理，升级时只改一处。
- vitest 与 coverage provider 强耦合，升级须同步；变异模块级静态变异体成本占比过高时，运行时长可能再度成为负担。

## 变更记录
- 2026-12-13：新增 devDependency `@testing-library/jest-dom`（经批准），`tests/setup.ts` 引入 `@testing-library/jest-dom/vitest` 全局扩展 expect，组件断言改用 DOM 状态 matcher（`toBeInTheDocument` 等）；依赖文件独立分支独立 PR。
- 2026-12-23：经批准升级 `@stryker-mutator/core` 与 `@stryker-mutator/vitest-runner` `10.1.1` → `10.2.0`（两包互钉同步）；TypeScript 7 移除编译器 JS API，Stryker 10.1.1 的 `TSConfigPreprocessor` 调用 `ts.parseConfigFileTextToJson` / `ts.resolveProjectReferencePath` 崩溃，10.2.0 改用 `jsonc-parser`（上游 issue #6111）。