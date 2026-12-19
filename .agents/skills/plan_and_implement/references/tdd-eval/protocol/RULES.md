# TDD 协议规则（默认配置：`.agents/skills/plan_and_implement/references/tdd-eval/protocol/default.json`）

## 不可妥协

- 先红后绿：必须运行测试靶确认红，不得跳过、不得改测试断言语义、不得伪造通过。
- 有效性口径只用 mutation kill set，不用覆盖率与测试数量代替。
- 硬规则：`kill set 回退即拒绝`（`compare-killset.mjs` 退出码 1 即 REJECT）。

## 固定 mutant universe（C/D 评估口径）

- 固定 universe = 样本 oracle 实现快照（`base_commit + oracle/impl.patch`）上的 `meta.mutation_scope`，与 baseline killset 使用同一变异体集合。
- 候选实现正确性仍由隐藏 oracle 测试验证；候选测试套件覆盖到固定 oracle 实现上，先通过兼容性运行（候选测试全部通过）才进入 mutation 审计。
- 候选测试在固定 universe 上计算 per-test kill set；`compare-killset.mjs` 以 baseline killset 为基准，回退即 REJECT；兼容性失败标记 `incompatible_with_fixed_universe`，不参与选型。
- 评估审计将 Stryker `timeoutMS` 固定为 30000ms（`mutation-audit.mjs --timeout-ms` 可覆盖），避免大测试套件在超时边界出现 `Killed`/`Timeout` 分类抖动；`coverageAnalysis=perTest` 与 `disableBail=true` 口径不变。
- 候选测试快照保存于 `out/step-c/<variant>/<sample>/candidate-tests/`，审计证书保存同目录。

## 测试准入

- 新测试只有具备 **独家 mutation kill 贡献**（`unique_kills > 0`）才进入永久套件。
- 无独家 kill 的新测试作为一次性探针：本次 diff 运行、用完丢弃，不入库。
- 例外：共享 kill 仅由零独家测试支撑时，按“kill set 非回退优先”保留最少必要例外并登记（证书记录 extra_retained）。
- 准入/缩减必须附 kill-set 非回退证书；回退即拒绝。

## 测试退出（Prune）

- Refactor 后执行 Prune：零独家 kill 测试降级为 probation，观察窗口后经 kill-set 证书删除。
- 删除决策以机器可检查的 kill set 非回退为准，不依赖 agent 主观判断。

## 修复循环上限

- 同一测试连续失败 **2 次**即退出修复循环，转入诊断或回滚；不得在改测试/改实现之间无限循环。
- 同一测试通过后失败计数清零。

## 上下文前缀稳定化

- 稳定内容（系统提示、纪律、仓库结构、TDD 协议、mutation 审计契约）固定放前缀；diff、失败摘要、per-file 指令放后缀。
- 状态：C3-context-prefix 在 C-full 中未通过三样本非回退（S2 kill set 35/41 回退、S3 候选测试不兼容），C/D 判定回滚 `stable_prefix=false`（`default.json` validation=`REJECTED_OR_UNVERIFIED_ROLLBACK`）。

## 关键命令

```bash
# 变更范围 mutation 审计（per-test kill set + unique_kills）
node .agents/skills/plan_and_implement/references/tdd-eval/tools/mutation-audit.mjs --workdir <workdir> \
  --mutate <changed-src> --test-files <entry-tests> --out <killset.json>

# kill set 非回退比较（回退退出码 1）
node .agents/skills/plan_and_implement/references/tdd-eval/tools/compare-killset.mjs <baseline.json> <candidate.json>

# 步骤 B 三旋钮证书与成本表
node .agents/skills/plan_and_implement/references/tdd-eval/tools/evaluate-knobs.mjs

# 固定 universe 离线自检（oracle 测试作为候选测试，应与 baseline killset 一致）
node .agents/skills/plan_and_implement/references/tdd-eval/tools/verify-fixed-universe.mjs --sample S3-AXY34-calendar-form

# 步骤 C-full 矩阵（单次 $3.5，总预算 $15；C5 回滚确认需显式 --include-c5）
node .agents/skills/plan_and_implement/references/tdd-eval/tools/run-step-c-matrix.mjs

# 步骤 D 收敛判定与成本对照
node .agents/skills/plan_and_implement/references/tdd-eval/tools/evaluate-step-d.mjs

# 导出脱敏 C/D 报告与证书到 reports/
node .agents/skills/plan_and_implement/references/tdd-eval/tools/export-step-cd-reports.mjs
```

## C/D 收敛结论（2026-12-20）

- C-full 9 次运行实际花费 `$11.830829`（总预算 `$15`）；`oracle_passed=8/9`、固定 universe `VALID=3/9`（仅 S1 三变体通过，均 kill_set=10 ⊇ baseline 9）。
- S2：C0 `INVALID_ORACLE`；C4 `INVALID_INCOMPATIBLE`；C3 `REJECT_KILL_REGRESSION`（35/41，回退 6）。
- S3：C0 `INVALID_INCOMPATIBLE`；C4 `REJECT_KILL_REGRESSION`（296/288，回退 4）；C3 `INVALID_INCOMPATIBLE`。
- D 判定：`stop_reason=REGRESSION_AND_NO_PASSING_CONFIGURATION`，无提升变体；`context.stable_prefix=false` 回滚；组合默认 `NOT_PROMOTED_INCOMPLETE_GATE_COVERAGE`；C5 未运行（剩余预算低于单次上限且上下文已回滚）。

## 步骤 B 产物

- 协议配置：`.agents/skills/plan_and_implement/references/tdd-eval/protocol/default.json`、`variants/`
- 证书：`.agents/skills/plan_and_implement/references/tdd-eval/out/optimization/certificates/*.json`
- 成本对照：`.agents/skills/plan_and_implement/references/tdd-eval/out/optimization/cost-comparison.json`
- 汇总报告：`.agents/skills/plan_and_implement/references/tdd-eval/out/optimization/knobs-report.json`
- C/D 可入库报告：`.agents/skills/plan_and_implement/references/tdd-eval/reports/`（`step-c-report.json`、`step-d-report.json`、`cost-comparison.json`、`certificates/`）