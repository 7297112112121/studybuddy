# 步骤 2：推送并提交 PR

**推送前本地预检**(消除已知 CI 失败类;任何一项红先修再推):

- 格式:`git diff --name-only origin/master...HEAD | grep -E '\.(ts|tsx)$' | xargs npx prettier --check`,有红跑 `prettier --write` 后重新提交;
- API_ROUTES 锁定测试:diff 触碰 `src/config/routes.ts` 时跑 `npx vitest run tests/unit/config/api-routes.test.ts`;
- Stryker 预跑(feat/refactor 大面积新增覆盖时):推送前本地 `npx stryker run` 预跑,突变明细本地直读,破线先补强再推;本地跑不动的在 PR 正文登记后跳过。

独立树形态用 `git -C <树路径>` 前缀,主树形态直接执行:

```bash
git push -u origin <branch>
gh pr create --base master \
  --title "<Conventional Commits 中文标题>" \
  --body "<改动范围 + 测试情况 + 关联工件文档链接>"
```

PR 标题沿用分支提交的 Conventional Commits 格式;正文最少写清改动范围与测试情况。
