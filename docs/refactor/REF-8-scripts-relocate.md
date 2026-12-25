
## 终态证据(REF-8 树内复验)

- taskview self-check:10/10 PASS
- ai-acceptance pytest(新路径):35 passed
- check-discipline-bindings 三份副本:全部通过
- workflow/action YAML:7 文件语法校验全过;classify-changes 本机冒烟(兜底 medium)通过
- CI 行为等价最终由 PR CI 实跑验证

## 行为等价偏差记录(经路径语义推导,安全方向)

1. seeds/dev-user.sql 归 `.agents/**` 后档位 light→file-only(CI 不消费种子,短路安全)。
2. `.github/scripts/**` 其余文件档位逐文件等价(render×2/killset/check-discipline 保持 light;classify/gate/wait/start-infra/配置保持 file-only)。
3. deploy 变更检测:CI 脚本变更仍命中 catch-all 触发部署(未加排除,保持原行为);仅 paths-filter.yml 自身条目换新路径,跳过语义不变。
4. numbering-seed.sql 无在档消费方,留 `scripts/seeds/`(无归属公共空间)。
5. ADR-0018 中 `.github/ci-tiers.json`/`scripts/ci/classify-changes.mjs` 路径描述为历史决策记录,未回改。
