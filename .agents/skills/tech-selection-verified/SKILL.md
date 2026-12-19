---
name: tech-selection-verified
description: >
  Use this skill when the user needs to select a technology stack, framework,
  library, or dependency for a software project, especially when comparing
  candidates or when the recommendation will be materialized as an install
  command, package manifest, or architecture decision. Do NOT use it for pure
  conceptual comparisons without implementation intent, or for evaluating AI
  models themselves.
---

# tech-selection-verified

## 触发与适用范围

用于：技术栈/框架/库/依赖选型，候选比较，结论将落为安装命令、依赖清单或架构决策。
不用于：没有落地意图的纯概念比较；评价 AI 模型本身。

## 核心原则

1. 模型负责提出候选与推理；确定性脚本负责事实核验与闸门控制。
2. Phase 3 只能消费脚本 JSON，不得由模型自行判定 PASS。
3. 未经注册表/仓库/漏洞库验证的依赖，不得进入最终推荐。
4. `UNKNOWN` 不是 `PASS`；关键项 `UNKNOWN` 即 `VERIFICATION_INCOMPLETE`。
5. 脚本只查询元数据，不安装包，不执行 `pip install` / `npm install`。
6. 事实失败即停；不得“看起来合理就放行”，不得在所有候选淘汰后强行推荐。
7. 每条证据必须带 `source` 与 `queried_at`；缺失视为未验证。
8. 不降低用户 non-negotiable 去迎合候选。

## 四阶段工作流

### Phase 1 需求锚定

输出选型约束清单，至少包含：

- `must_have`：必须满足的可验证约束。
- `nice_to_have`：加分项，不能覆盖硬约束。
- `out_of_scope`：明确不评估的范围。
- `org_non_negotiables`：组织不可妥协项（许可证、部署、合规、安全阈值等）。

信息不足时先反问 2–3 个关键问题（运行环境与语言、许可证策略、部署/数据/退出要求）。不得用猜测补齐关键约束。

### Phase 2 候选生成

- 提出 2–4 个候选。
- 每个候选必须包含 `claimed_version` 和 `claims_to_verify` 数组。
- 每条 claim 必须是 Phase 3 可核验的具体事实，例如：
  - “存在于 npm 注册表”
  - “最新稳定版为 2.x 且 6 个月内有发布”
  - “许可证为 MIT”
  - “当前 major 无 critical CVE”
- 禁止只写“生态好”“社区活跃”“很流行”等不可核验表述。
- 候选输入格式见 `assets/candidates.schema.json`。

### Phase 3 确定性事实核验闸门

执行：

```bash
python scripts/verify_all.py --candidates candidates.json --policy policy.json --out verification.json
```

返回码：`0` = 全部 PASS/PASS_WITH_WARNINGS；`2` = 存在 DISQUALIFIED_BY_FACT；`3` = VERIFICATION_INCOMPLETE。

检查顺序（脚本执行）：

1. 包存在性：失败输出 `HALLUCINATION_DETECTED`，立即淘汰。
2. 版本存在性/是否 yanked：声称版本不存在 → `VERSION_CLAIM_FALSE`。
3. typosquat 距离：同生态流行包 Levenshtein ≤2 且非已知别名 → WARN；同时存在性失败 → DANGER。
4. 已知漏洞：OSV.dev/GitHub Advisory；critical ≥1 或 high ≥3 → FAIL，除非用户显式豁免并记录理由与批准人。
5. 许可证：读取 SPDX，与 `org_non_negotiables` 比对；冲突 → FAIL。
6. 仓库活跃度：最近 commit、archived；归档且无已核验 successor → WARN 或 FAIL（按策略）。
7. 发布新鲜度：最新稳定版发布时间；声称活跃但 >12 个月无 release → WARN。
8. 依赖传染性：可选，默认关闭；未配置适配器不得声称已检查。

裁决规则：

- 任一关键项 `FAIL` → 候选 `DISQUALIFIED_BY_FACT`，不得进入 Phase 4 比较。
- 关键项 `UNKNOWN` → `VERIFICATION_INCOMPLETE`，`verification_complete=false`。
- 无 FAIL/UNKNOWN 但有 WARN → `PASS_WITH_WARNINGS`。
- 全部通过 → `PASS`。
- 关键项由 `policy.json` 的 `critical_checks` 定义，默认包含 existence、version_claim、vulnerabilities、license、repo_activity。

模型只读 `verification.json`，不得修改状态、不得用推测覆盖脚本结论。

### Phase 4 结构化裁决

仅对 `PASS` / `PASS_WITH_WARNINGS` 候选比较。比较维度见 `references/selection-dimensions.md`：

- 约束满足度
- 事实健康度
- 生态与退出成本
- 团队匹配度
- 长期维护风险

最终输出“技术选型决策卡片”，必须包含：

- 结论
- 核验摘要
- 为何不是其他候选
- 未纳入比较的候选及淘汰原因
- 人工复核项
- 证据来源与查询时间

模板见 `references/decision-card-template.md`，JSON Schema 见 `assets/decision-card.schema.json`。未通过存在性检查的候选只能出现在 `eliminated` 中并标注 `HALLUCINATION_DETECTED`，不得作为推荐或备选。

## 失败定义与停止条件

| 标识 | 含义 | 处理 |
| --- | --- | --- |
| `HALLUCINATION_DETECTED` | 注册表不存在该包名 | 立即淘汰，仅列 eliminated |
| `VERSION_CLAIM_FALSE` | 声称版本不存在 | 淘汰，或移除主张后重评 |
| `VERSION_CLAIM_MATERIALLY_FALSE` | 声称 major 与注册表最新稳定 major 不一致 | 淘汰 |
| `YANKED_VERSION` | 声称版本已被 yank | 淘汰 |
| `LICENSE_CONFLICT` / `NON_NEGOTIABLE_CONFLICT` | 许可证违反组织策略 | 淘汰，不降低约束 |
| `CRITICAL_VULNERABILITIES` / `HIGH_VULNERABILITIES` | 漏洞超阈值且未豁免 | 淘汰 |
| `REPO_ARCHIVED` | 仓库归档 | 按策略 WARN/FAIL；FAIL 则淘汰 |
| `NO_VERIFIED_CANDIDATE` | 所有候选均 `DISQUALIFIED_BY_FACT` | 输出该结论，不得强行推荐 |
| `NO_CANDIDATE_MEETS_NON_NEGOTIABLES` | 所有候选均与 non-negotiable 冲突 | 输出该结论，不得放宽约束 |
| `VERIFICATION_INCOMPLETE` | 注册表不可达/超时/限流或关键项 UNKNOWN | 不得放行，不得以“看起来合理”替代 |

脚本未返回证据或 `queried_at`：一律视为未验证。

## 硬闸门

1. 无 Phase 3 脚本结果，不得给出推荐。
2. 存在性 FAIL 的候选只能出现在 eliminated。
3. 关键项 UNKNOWN 导致 `VERIFICATION_INCOMPLETE`，不得输出 PASS。
4. 所有候选淘汰时停止，不强行推荐；可建议补充候选后重新核验。
5. 禁止输出绕过核验的 `pip install` / `npm install` 等直接安装命令。
6. 禁止模型覆盖脚本 verdict、豁免策略或捏造 `queried_at`。
7. 依赖传染性默认关闭；未配置适配器不得声称已检查。

## 输出契约

最终回复必须包含决策卡片，并引用 `verification.json` 路径。决策卡片字段：

- `conclusion`：结论与推荐候选（仅 PASS/PASS_WITH_WARNINGS）。
- `verification_summary`：逐候选核验状态摘要。
- `why_not_others`：为何不是其他候选（含 warnings）。
- `eliminated_candidates`：未纳入比较的候选、verdict、disqualifying_facts。
- `manual_review`：人工复核项。
- `evidence`：每项检查的 source、queried_at、evidence。

## 禁止事项

- 不得编造注册表 API、CLI 参数、漏洞数据或仓库状态。
- 不得让模型在 Phase 3 自行判定 PASS。
- 不得把 UNKNOWN 当 PASS，不得在注册表不可达时放行。
- 不得输出未通过存在性检查的候选作为推荐或备选。
- 不得生成自动安装依赖的脚本。
- 不得用“生态好”“社区活跃”替代可核验 claim。
- 不得在 SKILL.md 中塞入全部细节；细节放 references/scripts。

## 参考文件导航

| 文件 | 用途 |
| --- | --- |
| `references/selection-dimensions.md` | 比较维度、权重逻辑、证据来源、退出成本 |
| `references/registry-tool-matrix.md` | 生态→注册表 API→适配器接口与注意事项 |
| `references/hallucinated-packages.json` | 幻觉包样例清单（需持续维护） |
| `references/popular-packages.json` | typosquat 比较基线（有限示例，需维护） |
| `references/decision-card-template.md` | 决策卡片模板 |
| `references/implementation-notes.md` | 假设、依赖、API 限制、离线行为、测试方式 |
| `scripts/verify_all.py` | 统一核验入口 |
| `assets/*.schema.json` | 输入/结果/决策卡片 Schema |
| `tests/` | mock 网络的可运行测试 |