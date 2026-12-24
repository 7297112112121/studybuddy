# REF: 脚本归属分层迁移(scripts-relocate)

## 重构清单

1. 新建 `.github/scripts/`:收拢 `scripts/ci/`(classify-changes/gate-verify/wait-unit-shards/start-infra)、`render-test-summary.mjs`、`render-mutation-summary.mjs`、`ci-tiers.json`、`paths-filter.yml`、`tdd-econ-killset.mjs` 与 `check-discipline-bindings.mjs` 的 CI 侧副本。
2. 复制件:`tdd-econ-killset.mjs` → `.agents/skills/plan_and_implement/scripts/`;`check-discipline-bindings.mjs` → skill_create 与 skill_optimize 各一份(共三份,不做漂移同步处理)。
3. 技能归位:`pre-close-check.sh` → plan_and_implement/scripts/;`ai-acceptance/` 整包含 tests → ai_acceptance 技能;`seeds/dev-user.sql` → worktree-create。
4. 服务归位:`init-memory-db.sql` → services/agent-service/。
5. 留置 `scripts/`:`taskview/`(公共空间执行)、`deploy.sh`、`build-piston-image.sh`(运维,含服务器目录布局耦合)。
6. workflow 重写:4 个 YAML 仅可读性改造(composite actions 收拢重复段、统一结构注释),行为不变。
7. 契约表 `scripts/README.md` 重写;各技能 references/SKILL.md 路径引用行与 `.agents/rules/脚本黑盒纪律.md` 同步。

## 行为等价界定(不得变化)

- CI 行为:tier 分级、门闸轮询、并发取消、Trivy gate 读取范围、分片等待、pm 分类门控(CI-13)。
- 脚本 CLI 契约:入参、退出码、输出格式(taskview、kill-set 证书、渲染摘要、classify 输出)。
- 禁调禁读边界:CI 专属脚本本机禁调禁读不变。
- deploy.sh 服务器端执行路径 `./scripts/deploy.sh` 不变。

## 基线证据

- 基线 commit:5be6a499
- taskview self-check:10/10 PASS
- ai-acceptance pytest:35 passed(4.16s)
- CI 行为等价由 PR CI 实跑验证(本地无等价测试承载)

## 裁决记录

- 双用脚本复制多份、不做漂移处理;skill 脚本与其他脚本目录禁止互相依赖(开发者会话裁决)。
- ai-acceptance 归 ai_acceptance 技能(开发者会话裁决)。
- workflow 仅可读性重写、行为不变(开发者会话裁决)。
