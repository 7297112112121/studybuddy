---
title: ADR-0018：CI/CD 流水线采用 GitHub Actions
description: GitHub Actions 及其配套：TCR 镜像、Trivy/Dependabot、机密三层分界、变更门控与 ai-state 事件流
---

# ADR-0018：CI/CD 流水线采用 GitHub Actions

## 状态

已接受（2026-12-21 合并 ADR-0020：腾讯云 TCR 镜像仓库、ADR-0021：Trivy + Dependabot 安全扫描、ADR-0022：CI 机密管理、ADR-0026：CI 按变更路径裁剪、ADR-0045：ai-state 事件流、ADR-0048：CI 三档变更门控与并行阶段流水线；2026-12-24 其中 ai-state 事件流部分由 ADR-0054 取代并移除运行时）

## 日期

2026-11-12（2026-11-19 路径裁剪；2026-12-15 ai-state；2026-12-19 三档门控；2026-12-21 合并 ADR-0020、0021、0022、0026、0045、0048；2026-12-24 ai-state 由 ADR-0054 取代）

## 背景

- 公共仓库：Actions 免费，required reviewers 可用。
- 两台服务器跑 Compose，要求三环境。
- 部署面为两台腾讯云国内服务器；registry 随镜像读者就近；开源项目零持续成本；个人版限额免费、共享后端、无 SLA。
- 流水线需镜像门禁与依赖告警；TCR 个人版无内置扫描须自建；工具链免费。
- 公共仓库 PR 校验跑不可信代码，机密须不可见；应用机密只存服务器 `.env`。
- 原 ADR-0026 背景：闭合原流水线裁剪挂账；docs-only 现全量重建。
- PR 校验时长由变异测试与串行 verify 链主导：feat 约 500–670s，docs/skill 约 40–50s，小规模变更仍走全链。
- 静态 rules 纪律之外需要可审计的准入/准出状态翻转记录；分支状态看板以 Markdown 表格人工登记,机器不可靠读、无轨迹、登记 PR 噪声大。

## 决策

### 流水线与部署（原 ADR-0018）

CI/CD 采用 GitHub Actions：

- PR → lint / typecheck / Vitest / 构建 / E2E（临时 Compose）；零机密。
- push master → 构建 → 门禁 → 推仓库（短 SHA）→ 自动部署开发测试。
- push tag v* → production 环境 required reviewers 放行（禁自批）→ 部署生产。
- 4核4G 独占生产；2核4G 跑开发测试。
- 原生 ssh 拉镜像、迁移库、滚动更新；回滚 = 重放历史 tag。
- 不自建 runner；不上 GitOps；不追新。

### 镜像仓库：腾讯云 TCR 个人版（原 ADR-0020）

采用腾讯云 TCR 个人版 `ccr.ccs.tencentyun.com`，命名空间 `studybuddy`。

- tag：日常 = 短 SHA；发版附加 semver，回滚即重放部署作业。
- 登录凭证：固定密码，分环境存放。
- 扫描：个人版无内置，在流水线内做。

### 安全扫描：Trivy 镜像门禁 + Dependabot 依赖监听（原 ADR-0021）

采用 Trivy 镜像门禁 + Dependabot 依赖监听，零成本。

- trivy-action（Trivy 锁 0.76.2）：`--exit-code 1` 阻断 HIGH/CRITICAL，构建后推前，豁免进 `.trivyignore`。
- 每周 scheduled Trivy fs 扫存量与 Compose。
- 部署镜像由 Dependabot docker 生态监听，seaweedfs 重点。

### CI 机密管理：分环境隔离与三层分界（原 ADR-0022）

分环境隔离 + 三层分界：应用运行时机密零过 CI。

1. CI 只持 TCR 凭证与各服务器 SSH key，按 environment 分环境存放，production 加 required reviewers。
2. 应用运行时机密只存服务器 `.env`，CI 不持有。
3. `GITHUB_TOKEN` 最小权限；action 钉完整 commit SHA，白名单限官方组织，例外须 ADR 评审（现例外 dorny/paths-filter；ai-state 三个 workflow 持 `contents: write` 属原 ADR-0045 修订边界，仅用于事件流分支推进，不接触任何机密；该三个 workflow 已于 ADR-0054 移除）。

### 变更路径裁剪与三档门控（原 ADR-0026、ADR-0048）

1. ci.yml / deploy.yml 引入 dorny/paths-filter v4 裁剪；PR 侧裁剪已改由三档 ci-tiers 清单判定，deploy 侧仍适用 paths-filter（按无差异跳）。
2. 兜底式：命中无影响清单才跳；未命中、`.github/**` 全跑；跳过留痕 summary，重放兜底。
3. 三档门控：file-only（无影响清单）、light（提示词、文案、样式、脚本、agent-service）、medium（业务代码，兜底）；清单真源 `.github/ci-tiers.json`，判定脚本 `scripts/ci/classify-changes.mjs` 在门闸与 Docker 作业经 GitHub API 判定（不 checkout），阶段作业 checkout 后经本地 git diff 判定。
4. 必需检查名保持不变：`Lint & Type-check & Test & Build` 为门闸作业，轮询阶段作业结论并在门闸内完成单测 blob 合并、增量覆盖率阈值与摘要；`Docker build` 仅 medium 实际构建。
5. 阶段作业并行：Static checks（格式/lint/type-check 与接口测试并行，docker run 懒启动 PG/Redis，仅 light/medium）、Unit tests 5 分片、E2E 6 分片（仅 medium，`E2E_SKIP_BUILD=1` 复用预构建产物、workers 4）；Discipline bindings 并入门闸。
6. 变异测试迁出 PR 默认轨至 `mutation.yml`（夜间、手动、PR `run-mutation` 标签触发）；Stryker 增加并发（config 按 CPU 百分比 `50%`，CI 显式 `--concurrency 4`）与 `--incremental` 缓存复用，阈值不变（修订 ADR-0012 变异测试条款的 job 位置与触发）。

### AI 开发状态事件流：ai-state 孤儿分支（原 ADR-0045；2026-12-24 由 ADR-0054 取代并移除运行时，以下为历史记录）

1. 独立孤儿分支 `ai-state` 承载状态事件流,不携带源码历史;`master` 只放代码,任何代码 PR diff 不得出现事件文件。
2. 事件流 append-only JSONL,月分片 `events/YYYY-MM.jsonl`,只追加不修改旧行。
3. 事件字段固定 10 项:`seq, task_id, type, from_state, to_state, stage, commit_sha, evidence_hash, ts, actor`。
4. 类型与状态机:`task_registered` null→pending、`admitted` pending→admitted、`exited` admitted→exited。
5. 写入者唯一为 CI/门禁:`ai-state-register` workflow_dispatch 登记、`ai-state-admit` 监听 CI 通过、`ai-state-exit` 监听 master push(squash merge);全部经 `scripts/ai-state/append-event.mjs` 的 git plumbing + force-with-lease CAS 追加,共享 `ai-state-write` concurrency 串行队列;人工与 AI 只读,直接编辑事件文件禁止。
6. `admitted` 的 `commit_sha`=PR 头提交、`evidence_hash`=CI run 标识摘要;`exited` 的 `commit_sha`=squash commit;task_id 从分支名解析,2026-12-16 修订扩为 TYPE-N(AXY/FIX/REF/PERF/CHORE/DOC/SKILL/CI/UI,与分支类型一一对应;dependabot 不编号不进事件流),非 feat 类型编号经 `replay.mjs next-id <TYPE>` 重放 max+1 分配,分支名 `<type>/<ID>-<slug>`,解析不到编号即跳过。
7. 不引入投影/读模型文件,AI 读取直接重放:`scripts/ai-state/replay.mjs`(state/pending/trace)。
8. 分支状态看板退役,准入/准出改走事件流;分支占用仍与 `git worktree list` 双查。
9. 修订原 ADR-0022 边界:ai-state 三个 workflow 持 `contents: write`,仅用于事件流分支推进,不接触任何机密。

## 备选方案

### GitLab CI
- 优点：功能当量。
- 缺点：双仓库。
- 否决原因：与仓库原生一体。

### appleboy/ssh-action
- 优点：社区最大 SSH action。
- 缺点：个人维护，供应链面。
- 否决原因：原生 ssh 零供应链。

### GHCR
- 优点：免费，Actions 集成。
- 缺点：境外端点，跨境不可控。
- 否决原因：随消费者就近。

### Docker Hub
- 优点：生态默认，免费。
- 缺点：匿名限流；境外。
- 否决原因：限流加跨境双输。

### 阿里云 ACR 个人版
- 优点：国内大厂，有免费层。
- 缺点：跨厂商拉取，无增益。
- 否决原因：同厂商同地域优势。

### Harbor 自托管
- 优点：功能最全，完全自持。
- 缺点：多养一个服务。
- 否决原因：免费层已覆盖需求。

### TCR 企业版（基础）
- 优点：独享后端、SLA、扫描。
- 缺点：持续计费，存储走 COS。
- 否决原因：成本不成比例。

### Grype
- 优点：开源。
- 缺点：扫描面窄。
- 否决原因：Trivy 扫描面更广。

### osv-scanner
- 优点：OSV 源纯净。
- 缺点：镜像扫描非强项。
- 否决原因：需原生扫描器。

### TCR 内置扫描
- 优点：企业版内置。
- 缺点：需企业版。
- 否决原因：不为扫描买企业版。

### 仓库级 secrets（不分环境）
- 优点：配置最简。
- 缺点：共用密钥，无审批门禁。
- 否决原因：Environments 免费。

### 腾讯云 SSM
- 优点：托管、集中轮换。
- 缺点：CI 仍需凭证访问。
- 否决原因：解决不存在的问题。

### HashiCorp Vault
- 优点：轮换成熟。
- 缺点：许可证 + 运维面。
- 否决原因：双杀。

### 原生 paths
- 优点：零依赖。
- 缺点：卡检查。
- 否决原因：粒度差。

### 拆分文件
- 优点：无第三方。
- 缺点：维护翻倍。
- 否决原因：不划算。

### 手写 diff
- 优点：透明。
- 缺点：自维护。
- 否决原因：负担重。

### 仅 PR 层
- 优点：零漂移。
- 缺点：push 全量。
- 否决原因：兜底可控。

### 依赖图测试影响面裁剪
- 否决原因：维护成本与漏测风险，本期不采纳。

### 补充缓存（.next / Playwright 浏览器 / uv）
- 已评估 Playwright 浏览器与 uv venv 缓存：恢复耗时高于收益，回退不启用；`.next` 缓存暂缓。

### 保留看板 + 事件流并存
- 优点:改动半径小。
- 缺点:双真源漂移,登记双重维护。
- 否决原因:两套状态必然不一致。

### 投影/读模型文件
- 优点:读取快。
- 缺点:可被手改,破坏审计。
- 否决原因:1000 条线性重放毫秒级,无需投影。

### 数据库承载状态
- 优点:强一致。
- 缺点:状态离开仓库,审计与权限绕行 CI。
- 否决原因:事件流须与代码同源可回放。

## 后果

### 正面
- 零持续成本；晋升全可追溯。
- 镜像拉取不跨境，可走内网；零持续成本。
- 零安全扫描成本，高危镜像到不了服务器；Trivy 管构建与存量，Dependabot 管部署镜像。
- 爆炸半径收敛为两个可轮换凭证；低环境凭证与生产密钥分离。
- docs PR 秒级，push 不重建；留痕可审计，例外可复用。
- 实测时长：light 约 56s、medium 约 115s；file-only 必需检查作业 3–4s（整体运行时长受 GitHub Actions 调度固定延迟影响）。
- 状态可审计:任意 task_id 全轨迹可重放,与 CI run/commit 双向可回溯;代码 PR 历史干净,登记零 PR 噪声。

### 负面
- 开发 / 测试共驻 2核4G；runner 排队不可控。
- TCR 共享后端、限额、无 SLA；故障即阻塞部署，缓解为 tag 重推。
- `.trivyignore`、Dependabot 配置与锁版本是新维护面，随季度回顾升级。
- 多环境 secret 各自维护，不可回读，错配只能删除重建。
- 第三方供应链与 changes 入回顾。
- light 档跳过 E2E 与镜像构建；变异质量门禁由 PR 期转为夜间/按需；门闸作业依赖 Actions jobs API 轮询，需 `actions: read` 权限。
- 三个 workflow 持写权限,进 CI 审查面；事件流损坏需人工处置(坏行不可改,append-only)。

### 风险
- Actions 故障即部署中断；runbook 保留手工部署。
- TCR 固定密码无自动轮换，季度轮换；供应链风险：action 一律钉完整 commit SHA。
- PR 校验不引用 secret，接触面为零；TCR 凭证与 SSH key 无自动轮换，季度轮换入回顾清单。
- skipped 计为通过需实测，否则回退；漏部署以兜底与重放压制。
- 分片数调整须同步门闸预期作业名；必需检查名与 ruleset 保持一致。
- workflow_run 反查 PR 的 GitHub 怪癖(如 fork PR pull_requests 为空)——已用 gh 反查兜底,查不到即跳过;CAS 竞态由串行队列消除,重试仅兜底。