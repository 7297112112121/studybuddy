# 步骤 2：推送并提交 PR

**推送前本地预检**(消除已知 CI 失败类;任何一项红先修再推):

- 格式:`git diff --name-only origin/<基分支>...HEAD | grep -E '\.(ts|tsx)$' | xargs npx prettier --check`,有红跑 `prettier --write` 后重新提交;
- 锁定测试双份:diff 触碰 `src/config/routes.ts` 时两份静态锁定测试都要同步并本地跑过——`tests/unit/config/api-routes.test.ts` 与 `tests/unit/config/routes.test.ts`,漏一即 CI 红(AXY-44 e94cd90 / AXY-47 ca5c220 教训);
- 类型检查补位:新增/修改过测试文件时推送前跑 `npx tsc --noEmit`(测试桩链 mock 返回值缺 `as never` 断型一类错误 vitest 不报、CI type-check 拦,AXY-47 bf4f63d 教训);
- Stryker 预跑(feat/refactor 大面积新增覆盖时):推送前本地 `npx stryker run` 预跑,突变明细本地直读,破线先补强再推;本地跑不动的在 PR 正文登记后跳过;
- 覆盖率分母核对:diff 触碰的既有 src 文件无对应单测或靶面不全时,收口前补靶或显式登记(门禁按变更文件增量分母卡分支≥60,AXY-50 run 50250271352 教训);可本地 `--coverage.include <触碰文件>` 复算;
- 生产构建:diff 触碰 feature barrel 或新增客户端组件引入时推送前跑 `pnpm build`(dev 不报、Turbopack 生产构建才挂的依赖拉入型红,AXY-50 run 50248992108 教训);
- 判绿口径:全量单测判绿除 Test Files/Tests 行外必看 Errors 行——unhandled error 使「测试全过」仍非零退出并拖垮 Stryker dry-run(AXY-50 run 50250271352 教训)。

独立树形态用 `git -C <树路径>` 前缀,主树形态直接执行:

```bash
git push -u origin <branch>
gh pr create --base <基分支> \
  --title "<Conventional Commits 中文标题>" \
  --body "<改动范围 + 测试情况 + 关联工件文档链接>"
```

PR 标题沿用分支提交的 Conventional Commits 格式;正文最少写清改动范围与测试情况。
