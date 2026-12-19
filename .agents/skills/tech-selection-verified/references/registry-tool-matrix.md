# 注册表与工具矩阵

## 默认 HTTP 后端

| 生态/检查 | 公共 API | 读取字段 | 注意事项 |
| --- | --- | --- | --- |
| npm | `https://registry.npmjs.org/{name}` | `versions`、`dist-tags.latest`、`time`、`license`、`repository` | scoped 包名需把 `/` 编码为 `%2F`；不执行安装 |
| PyPI | `https://pypi.org/pypi/{name}/json` | `info.version`、`releases`、`info.license_expression`/`license`、`project_urls` | release 可能 yanked；license 字段可能是全文，需回退 classifier |
| crates.io | `https://crates.io/api/v1/crates/{name}` | `crate.max_stable_version`、`versions[].num/yanked/created_at/license`、`crate.repository` | 必须带 User-Agent；遵守速率限制 |
| Go proxy | `https://proxy.golang.org/{module}/@latest`、`/@v/list` | `Version`、`Time`、版本列表 | 大写字母按 proxy 规则转义为 `!lower`；license 常需回退 GitHub 元数据 |
| NuGet | `https://api.nuget.org/v3-flatcontainer/{id}/index.json`、nuspec、registration | 版本列表、nuspec license/repository、registration `published` | 包名大小写不敏感，统一小写；时间字段可能不可得 |
| OSV.dev | `POST https://api.osv.dev/v1/query` | `vulns[].id/aliases/severity/database_specific.severity` | 请求体：`{"package":{"name":"...","ecosystem":"..."}}`；严重级别缺失时记 UNKNOWN |
| GitHub | `https://api.github.com/repos/{owner}/{repo}` | `archived`、`pushed_at`、`license.spdx_id`、`html_url` | 未认证约 60 次/小时；可设 `GITHUB_TOKEN` |
| GitLab | `https://gitlab.com/api/v4/projects/{urlencoded_path}` | `archived`、`last_activity_at`、`license` | 私有项目需 `GITLAB_TOKEN` |

## 可选工具适配

可选工具：`pkgguard-cli`、`slopcheck`、`ghostpkg`。

约束：

- 不得假设这些工具的 CLI 参数、子命令名或输出格式。
- 默认实现只使用上面的公共 HTTP API。
- 本 Skill 不内置任何第三方 CLI 调用，不自动安装工具。
- 未实测参数前，不得写入脚本。

### 适配器接口契约（团队侧实现）

若团队需要接入上述工具，由其提供包装器，把工具输出转换为统一检查结果。配置方式：

```text
环境变量：TSV_ADAPTER_CMD=/abs/path/to/team-wrapper
调用方：团队在运行 verify_all.py 前生成适配器结果，或以包装器替换对应 check 模块
输入 JSON（stdin）：
{"check":"existence|version_claim|typosquat|vulnerabilities|license|repo_activity|release_freshness",
 "ecosystem":"npm|pypi|crates|go|nuget","name":"...","version":"...","policy":{}}
输出 JSON（stdout）：
{"status":"PASS|WARN|FAIL|UNKNOWN","source":"...","evidence":"...","queried_at":"ISO-8601",
 "code":null,"codes":[]}
```

要求：

1. 输出必须包含 `status`、`source`、`evidence`、`queried_at`。
2. `UNKNOWN` 不得改写成 `PASS`。
3. 适配器不得执行包安装或运行候选代码。
4. 包装器必须由团队审查后启用；当前脚本不自动加载 `TSV_ADAPTER_CMD`，避免执行未确认命令。

## 失败映射

- 404 / 不存在：存在性 `FAIL`，`HALLUCINATION_DETECTED`。
- 超时 / 网络错误 / 429 / 5xx 重试耗尽：`UNKNOWN`，不得 PASS。
- 无效 JSON / 缺字段：`UNKNOWN`，evidence 说明解析失败。