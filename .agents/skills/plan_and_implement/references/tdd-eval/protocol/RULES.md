# TDD 协议规则（默认配置：`.agents/skills/plan_and_implement/references/tdd-eval/protocol/default.json`）

## 不可妥协

- 先红后绿：必须运行测试靶确认红，不得跳过、不得改测试断言语义、不得伪造通过。
- 有效性口径只用 mutation kill set，不用覆盖率与测试数量代替。
- 硬规则：`kill set 回退即拒绝`（`compare-killset.mjs` 退出码 1 即 REJECT）。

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
- 状态：离线仅能观测历史 cache 命中率，收益须在 C 步真实 agent 运行中 A/B 验证（当前标记 `UNVERIFIED_OFFLINE`）。

## 关键命令

```bash
# 变更范围 mutation 审计（per-test kill set + unique_kills）
node .agents/skills/plan_and_implement/references/tdd-eval/tools/mutation-audit.mjs --workdir <workdir> \
  --mutate <changed-src> --test-files <entry-tests> --out <killset.json>

# kill set 非回退比较（回退退出码 1）
node .agents/skills/plan_and_implement/references/tdd-eval/tools/compare-killset.mjs <baseline.json> <candidate.json>

# 步骤 B 三旋钮证书与成本表
node .agents/skills/plan_and_implement/references/tdd-eval/tools/evaluate-knobs.mjs
```

## 步骤 B 产物

- 协议配置：`.agents/skills/plan_and_implement/references/tdd-eval/protocol/default.json`、`variants/`
- 证书：`.agents/skills/plan_and_implement/references/tdd-eval/out/optimization/certificates/*.json`
- 成本对照：`.agents/skills/plan_and_implement/references/tdd-eval/out/optimization/cost-comparison.json`
- 汇总报告：`.agents/skills/plan_and_implement/references/tdd-eval/out/optimization/knobs-report.json`