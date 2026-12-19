# 实现说明

## 生成时假设

- 默认组织策略允许 MIT、Apache-2.0、BSD-2/3-Clause、ISC、MPL-2.0、PSF-2.0；拒绝 GPL/AGPL/LGPL。
- 默认关键检查：existence、version_claim、vulnerabilities、license、repo_activity。
- 默认 repo archived → FAIL；仓库/发布超过 365 天 → WARN。
- 默认漏洞阈值：critical ≥1 FAIL；high ≥3 FAIL（`max_critical=0`，`max_high=2`）。
- `claimed_version` 表示候选所依据的版本；范围主张按 major 与最新稳定版比较。
- 依赖传染性检查默认关闭，且当前未实现自动扫描；启用前需配置适配器，不得声称已检查。
- 运行环境假定可访问公共注册表 API；不可访问时输出 UNKNOWN，不做离线猜测。
- 测试使用 mock 网络，不访问真实注册表，不安装任何包。

## 依赖

- Python 3.11+，仅使用标准库。
- 无必需第三方包；`requirements.txt` 不需要。
- 可选工具 `pkgguard-cli`、`slopcheck`、`ghostpkg` 不内置调用、不假设参数；见 `registry-tool-matrix.md` 适配器契约。

## API 限制

- npm：scoped 名称需编码 `/`；`time` 字段提供版本发布时间。
- PyPI：license 可能是全文，回退 `license_expression` 与 classifiers；yanked 按 release 文件判断。
- crates.io：要求 User-Agent；版本 yanked 字段可用。
- Go proxy：不直接提供 license；GitHub 模块回退 GitHub API，其他托管可能 UNKNOWN。
- NuGet：flat container 无发布时间，回退 registration；nuspec 解析失败则 license/repository 可能 UNKNOWN。
- OSV.dev：严重级别可能来自 `database_specific.severity` 或 CVSS 向量；缺失时整体 UNKNOWN。
- GitHub 未认证约 60 次/小时，可设 `GITHUB_TOKEN`；GitLab 可设 `GITLAB_TOKEN`。
- 所有请求带超时、User-Agent、有限重试；404 不重试，429/5xx 重试后仍失败记 UNKNOWN。

## 离线行为

- 任何关键元数据请求失败（超时、限流、网络错误）→ 对应检查 `UNKNOWN`。
- 关键项 `UNKNOWN` → 候选 `VERIFICATION_INCOMPLETE`，整体退出码 3。
- 离线时不回退到模型记忆，不输出未验证推荐。

## 测试运行

```bash
cd tech-selection-verified
python -m unittest discover -s tests -v
```

测试通过 `unittest.mock` 替换 `common.http_get_json/http_get_text/http_post_json`，不真实联网。

## policy.json 示例

```json
{
  "org_non_negotiables": {
    "allowed_licenses": ["MIT", "Apache-2.0", "BSD-3-Clause", "ISC"],
    "denied_licenses": ["GPL-3.0-only", "AGPL-3.0-only"],
    "license_unknown": "UNKNOWN",
    "archived_repo": "FAIL"
  },
  "critical_checks": ["existence", "version_claim", "vulnerabilities", "license", "repo_activity"],
  "vulnerabilities": {"max_critical": 0, "max_high": 2},
  "vulnerability_exemptions": [],
  "typosquat": {"max_distance": 2},
  "repo_activity": {"stale_days": 365, "archived_verdict": "FAIL", "stale_verdict": "WARN"},
  "release_freshness": {"stale_days": 365, "stale_verdict": "WARN"},
  "transitive": {"enabled": false}
}
```

## 维护说明

- `hallucinated-packages.json` 与 `popular-packages.json` 为有限示例，需团队持续维护。
- typosquat 基线不完整，只能作为 WARN/DANGER 信号，不能替代人工名称确认。
- 仓库 successor 未自动识别；archived 结论需人工确认是否存在继任项目。
- 许可证表达式解析为简化 OR/AND 分支判断，不处理复杂 SPDX 例外条款。