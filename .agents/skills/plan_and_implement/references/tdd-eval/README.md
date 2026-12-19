# tdd-eval — TDD 自我优化基础设施

只提供样本任务库、度量入口与输出目录，不含业务代码改动，不执行 TDD 优化。

## 实际路径

| 用途 | 路径 | 说明 |
| --- | --- | --- |
| 样本任务库 | `.agents/skills/plan_and_implement/references/tdd-eval/samples/` | 3 个真实 feature/fix 样本，索引 `samples/index.json` |
| 度量器入口 | `.agents/skills/plan_and_implement/references/tdd-eval/tools/` | 纯 Node.js ESM 脚本，无新增依赖 |
| 输出目录（本地） | `.agents/skills/plan_and_implement/references/tdd-eval/out/` | 基线 JSON、临时 workdir；已加入 `.gitignore` 与 AI 只读清单 |
| 基线结果 | `.agents/skills/plan_and_implement/references/tdd-eval/out/baseline/baseline.json` | 3 样本汇总对照 JSON |
| 样本级结果 | `.agents/skills/plan_and_implement/references/tdd-eval/out/baseline/<sample-id>/` | `metrics.json`、`killset.json`、`self-compare.json` |
| C/D 可入库报告 | `.agents/skills/plan_and_implement/references/tdd-eval/reports/` | 脱敏汇总、成本对照、`certificates/` kill-set 证书 |

## 工具选型

- 语言/测试/变异：TypeScript + Vitest `5.1.0`（经 `scripts/run-vitest.mjs` 调用）+ Stryker `10.1.1` / `@stryker-mutator/vitest-runner` `10.1.1`（项目已有 devDependencies）。
- 安装命令（仅新环境需要）：`pnpm install`；若缺失变异依赖：`pnpm add -D @stryker-mutator/core@10.1.1 @stryker-mutator/vitest-runner@10.1.1`。
- 度量脚本：Node.js 内置模块（`node:child_process`、`node:fs`），不引入新框架。
- 父提交快照：`git archive <base_commit>` 解包到 `.agents/skills/plan_and_implement/references/tdd-eval/out/work/<id>`（无 `.git` 目录）。
- 平台适配：Windows 下 `workdir/node_modules` 用 junction 链接仓库依赖；Stryker 在临时 workdir 上使用 `inPlace` 规避 sandbox 不识别 junction 的问题。
- token/轮次来源：本地 Claude Code session JSONL 日志（`~/.claude/projects/...`），去重 `message.id` 后累加 usage；测试命令失败次数计为 `repair_rounds`。

## 样本 ID

| 样本 ID | 类型 | 标题 | base_commit |
| --- | --- | --- | --- |
| `S1-AXY48-background-visual` | feat | AXY-48 背景视觉统一治理 | `0541e71b5502c75beca4eaa910bf1687c9c22ec8` |
| `S2-AXY33-stars-texture` | fix | AXY-33 星点背景烘焙纹理化消除输入卡顿 | `d0418617670a391b4c9b74771d9a3767d4c0e5f5` |
| `S3-AXY34-calendar-form` | feat | AXY-34 日程表单与入口调整 | `570344599e040f2514c5baedc555f40ec3e894cb` |

样本地图：`task.md`（任务描述）、`meta.json`（可见元信息）、`base_snapshot/`（变更路径父提交切片）、`oracle/`（正确实现/测试，评估器专用）、`oracle/provenance.json`（来源提交与分类）。

## 入口用法

```bash
# 重建样本任务库（可重复）
node .agents/skills/plan_and_implement/references/tdd-eval/tools/build-samples.mjs

# 一条命令跑通 3 个样本并生成 baseline
node .agents/skills/plan_and_implement/references/tdd-eval/tools/run-baseline.mjs

# 单样本运行（红→绿→session 指标→mutation 审计）
node .agents/skills/plan_and_implement/references/tdd-eval/tools/run-sample.mjs --sample S2-AXY33-stars-texture [--skip-mutation] [--keep-work]

# 变更范围 mutation 审计，输出 per-test kill set（含 unique_kills）
node .agents/skills/plan_and_implement/references/tdd-eval/tools/mutation-audit.mjs --sample S2-AXY33-stars-texture \
  --workdir .agents/skills/plan_and_implement/references/tdd-eval/out/work/S2-AXY33-stars-texture \
  --out .agents/skills/plan_and_implement/references/tdd-eval/out/baseline/S2-AXY33-stars-texture/killset.json

# 任意 diff 范围审计（不依赖样本元信息）
node .agents/skills/plan_and_implement/references/tdd-eval/tools/mutation-audit.mjs --workdir <workdir> \
  --mutate src/feature/x/a.ts,src/feature/x/b.tsx \
  --test-files tests/unit/feature/x/a.test.ts \
  --out .agents/skills/plan_and_implement/references/tdd-eval/out/killset.json

# 从本地 AI session 日志或 CLI JSON 提取 token/轮次
node .agents/skills/plan_and_implement/references/tdd-eval/tools/extract-session-metrics.mjs <session.jsonl|dir|cli.json> [--out <json>]

# 比较 baseline 与后续轮次 kill set / 成本；回退时退出码 1（REJECT）
node .agents/skills/plan_and_implement/references/tdd-eval/tools/compare-killset.mjs <baseline-killset.json> <candidate-killset.json> [--out <json>]

# 步骤 B 单点优化评估（三旋钮证书 + 成本对照）
node .agents/skills/plan_and_implement/references/tdd-eval/tools/evaluate-knobs.mjs

# 固定 mutant universe 离线自检（oracle 测试作为候选测试）
node .agents/skills/plan_and_implement/references/tdd-eval/tools/verify-fixed-universe.mjs --sample S3-AXY34-calendar-form

# 步骤 C-full 矩阵（默认 9 组，单次 $3.5 / 总预算 $15；--include-c5 追加回滚确认矩阵）
node .agents/skills/plan_and_implement/references/tdd-eval/tools/run-step-c-matrix.mjs

# 步骤 D 收敛判定与成本对照
node .agents/skills/plan_and_implement/references/tdd-eval/tools/evaluate-step-d.mjs

# 导出脱敏报告与证书到 reports/
node .agents/skills/plan_and_implement/references/tdd-eval/tools/export-step-cd-reports.mjs
```

协议配置与规则：`.agents/skills/plan_and_implement/references/tdd-eval/protocol/default.json`、`.agents/skills/plan_and_implement/references/tdd-eval/protocol/RULES.md`、`.agents/skills/plan_and_implement/references/tdd-eval/protocol/variants/`；步骤 B 产物位于 `.agents/skills/plan_and_implement/references/tdd-eval/out/optimization/`。

## 输出 JSON 要点

- `metrics.json`：`tokens`、`rounds`/`repair_rounds`、`new_tests`、`test_file_delta`、`verification.red/green`、`mutation.summary`、`kill_set`（可直接作为 `compare-killset.mjs` 输入，同时比较成本）。
- `killset.json`：`kill_set`（全局）、`per_test[]`（每项含 `kills` 与 `unique_kills`）、`summary`（含 `unique_kill_mutants`）。
- mutation 审计启用 `disableBail: true`，`killedBy` 记录全部能杀死变异体的测试，`unique_kills` 为真独家贡献；评估配置固定 Stryker `timeoutMS=30000`（可用 `--timeout-ms` 覆盖），避免大测试套件 `Killed`/`Timeout` 分类抖动。
- `compare-killset.mjs`：硬规则 `candidate.kill_set ⊇ baseline.kill_set`；否则 `verdict: REJECT` 且退出码 1。
- 不使用覆盖率或测试数量作为优化目标；mutation kill set 是有效性口径。
- C/D 固定 universe 口径：在 `base_commit + oracle/impl.patch` 的固定 oracle 实现上覆盖候选测试树，先跑候选测试兼容性（全部通过才继续），再对 `meta.mutation_scope` 运行 `mutation-audit.mjs`，以 baseline killset 比较；`variant-result.json` 记录 `gate_verdict`（`VALID` / `INVALID_ORACLE` / `INVALID_INCOMPATIBLE` / `AUDIT_ERROR` / `REJECT_KILL_REGRESSION`）与 `mutation.universe="fixed_oracle_impl"`。
- 候选测试快照保存在 `out/step-c/<variant>/<sample>/candidate-tests/`；固定 universe killset 与 `kill-set-certificate.json` 同目录保存。

## C/D 结果（2026-12-20）

C-full 9 次真实模型运行累计花费 `$11.830829`（总预算 `$15`；oracle 通过 8/9，固定 universe `VALID` 3/9）：

| 样本 | 变体 | oracle | 固定 universe 门禁 | kill_set / baseline | tokens.total | cost_usd | rounds | new_tests |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| S1 | C0-current | true | VALID | 10 / 9 | 643,132 | 0.809295 | 2 | 13 |
| S1 | C4-default | true | VALID | 10 / 9 | 621,678 | 0.885423 | 4 | 10 |
| S1 | C3-context-prefix | true | VALID | 10 / 9 | 617,045 | 0.938062 | 1 | 17 |
| S2 | C0-current | false | INVALID_ORACLE | — | 354,408 | 0.598160 | 1 | 5 |
| S2 | C4-default | true | INVALID_INCOMPATIBLE | — | 207,118 | 0.406408 | 1 | 5 |
| S2 | C3-context-prefix | true | REJECT_KILL_REGRESSION | 35 / 41 | 322,414 | 0.705181 | 1 | 4 |
| S3 | C0-current | true | INVALID_INCOMPATIBLE | — | 2,492,567 | 2.754781 | 2 | 11 |
| S3 | C4-default | true | REJECT_KILL_REGRESSION | 296 / 288 | 1,998,880 | 2.442668 | 1 | 9 |
| S3 | C3-context-prefix | true | INVALID_INCOMPATIBLE | — | 2,084,061 | 2.290851 | 1 | 17 |

D 收敛判定：无变体达到三样本全部通过（`stop_reason=REGRESSION_AND_NO_PASSING_CONFIGURATION`）；`context.stable_prefix` 回滚为 `false`；组合默认 `NOT_PROMOTED_INCOMPLETE_GATE_COVERAGE`；C5 因剩余预算不足未运行。S1 三个有效变体 `cost_per_kill` 差异均小于 10% 阈值。完整脱敏报告与证书见 `reports/`。

## 当前基线（2026-12-20，disableBail + timeoutMS=30000 重算）

| 样本 | tokens.total | rounds | new_tests | kill_set_size | unique_kill_mutants |
| --- | ---: | ---: | ---: | ---: | ---: |
| S1 | 15,175,847 | 1 | 14 | 9 | 2 |
| S2 | 12,497,739 | 5 | 12 | 41 | 10 |
| S3 | 16,466,333 | 9 | 26 | 288 | 91 |
| 合计 | 44,139,919 | 15 | 52 | 338 | 103 |

## AI 不可读/只读路径

优化阶段 AI 禁止读取与修改以下路径（已写入 `.claude/settings.local.json` 的 `permissions.deny`，并登记于 `.agents/skills/plan_and_implement/references/tdd-eval/AI_IGNORE.md`）：

- `.agents/skills/plan_and_implement/references/tdd-eval/samples/*/oracle/**`（正确实现 diff、正确测试 patch、正确文件与 provenance）
- `.agents/skills/plan_and_implement/references/tdd-eval/out/**`（度量输出、baseline、临时 workdir）

优化阶段 AI 只可读取样本的 `task.md`、`meta.json`、`base_snapshot/`，以及由 `run-sample` 物化的无 `.git` workdir；禁止通过主仓库 `git show <来源提交>` 绕过 oracle 边界。