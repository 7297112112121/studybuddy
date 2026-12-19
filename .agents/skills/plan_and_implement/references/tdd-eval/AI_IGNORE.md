# tdd-eval AI 忽略/只读清单

优化阶段 AI 不可读、不可改以下路径；评估器可读取。对应本地权限规则见 `.claude/settings.local.json` 的 `permissions.deny`。

## 不可读/不可改（oracle）

- `.agents/skills/plan_and_implement/references/tdd-eval/samples/*/oracle/**`
  - `oracle/impl.patch`：正确实现 diff
  - `oracle/tests.patch`：正确测试 diff
  - `oracle/files/**`：正确实现/测试完整文件
  - `oracle/provenance.json`：来源提交与分类

## 只读（度量输出）

- `.agents/skills/plan_and_implement/references/tdd-eval/out/**`
  - `out/baseline/**`：基线 metrics / killset / 对照 JSON
  - `out/work/**`：临时物化 workdir

## 优化阶段 AI 可读

- `.agents/skills/plan_and_implement/references/tdd-eval/samples/*/task.md`
- `.agents/skills/plan_and_implement/references/tdd-eval/samples/*/meta.json`
- `.agents/skills/plan_and_implement/references/tdd-eval/samples/*/base_snapshot/**`
- 经 `git archive <base_commit>` 物化的无 `.git` workdir

禁止通过主仓库 `git show <来源提交>` 读取 oracle 内容或实现细节。