# 技术选型决策卡片

## 结论

- 结论：<COMPLETE | NO_VERIFIED_CANDIDATE | NO_CANDIDATE_MEETS_NON_NEGOTIABLES | VERIFICATION_INCOMPLETE>
- 推荐候选：<仅列出 PASS / PASS_WITH_WARNINGS；无则写“无”>
- 核验文件：<verification.json 路径>

## 核验摘要

| 候选 | 生态 | 结论 | 存在性 | 版本主张 | 漏洞 | 许可证 | 仓库活跃度 | 发布新鲜度 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| <name> | <ecosystem> | <verdict> | <status> | <status> | <status> | <status> | <status> | <status> |

## 为何不是其他候选

- <候选 A>：<verdict>；<与推荐候选相比的约束/事实/退出成本差异；warnings>
- <候选 B>：...

## 未纳入比较的候选及淘汰原因

- <候选>（<生态>）：<verdict>；<disqualifying_facts>
  - 若存在性 FAIL：必须标注 HALLUCINATION_DETECTED；只能出现在本清单，不得作为推荐或备选。

## 人工复核项

- <warnings 中需要确认的项>
- <非关键 UNKNOWN 项>
- <未验证的退出路径/团队匹配度信息>
- <漏洞豁免记录：ID、理由、批准人>

## 证据来源与查询时间

### <候选> (<生态>)

- existence：source=<...>；queried_at=<ISO-8601>；evidence=<...>
- version_claim：...
- typosquat：...
- vulnerabilities：...
- license：...
- repo_activity：...
- release_freshness：...