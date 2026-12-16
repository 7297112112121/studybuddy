# worktree-pr 工作流细则

## 1. 前置检查

- 独立工作树形态:`git worktree list` 确认树存在;`git -C <树路径> status --short` 干净(不干净走硬门禁 1);
- 主树分支形态(无独立树):主树 `git status --short` 干净、当前分支非 master;
- `gh auth status` 可用;远程为 origin(基分支固定 master);
- 重放 ai-state 事件流(`node scripts/ai-state/replay.mjs trace <TYPE-N>`):确认本编号任务在册且当前为 admitted(不在册先按 worktree-create 步骤 3 补登记;dependabot 等无编号分支不进事件流,跳过本项);
- DoD:形态判定完成(独立树 / 主树分支),检查全过。

## 2. 推送并提交 PR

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

## 3. 处理 PR 提交错误(对照表)

| 症状                                         | 处置                                                                                |
| -------------------------------------------- | ----------------------------------------------------------------------------------- |
| `no upstream branch` / 提示先推送            | 回到第 2 步先 `git push -u origin <branch>`                                         |
| `a pull request for branch X already exists` | 复用既有 PR:`gh pr view <branch> --web` 或带编号继续第 4 步,不新建                  |
| CI 未通过                                    | `gh pr checks` 看失败项;失败日志窄摄取单遍 grep 不落盘:`gh run view --job <失败job> --log-failed \| grep -E '\[warn\]|AssertionError|FAIL \|Tests  |error TS|\[Survived\]|\[NoCoverage\]|mutation score|ELIFECYCLE'`;按结果修复后 push(新提交自动进同一 PR),再等绿灯 |
| 合并冲突                                     | `git fetch origin && git rebase origin/master`,解决后 `git push --force-with-lease` |
| 网络 / SSH 失败                              | 本环境可能需代理(如 `HTTPS_PROXY=http://127.0.0.1:7897`)后重试一次                  |
| 其余未知错误                                 | 原样呈报用户(硬门禁 6)                                                              |

## 4. squash merge、树回收与分支清理

```bash
gh pr checks --watch            # 等 CI 全绿
gh pr merge --squash \
  --subject "<PR标题> (#<PR编号>)" \
  --body "<PR正文或提交摘要>"
gh pr view --json state -q .state   # 必须输出 MERGED,才可继续
```

- 独立工作树形态(在主树执行;删库/删分支交互按实际需要答 y;非交互自动化(如 AI 会话收束)加 `-y`,调用方须已确认 PR 已合并):

```bash
bash .agents/skills/worktree-pr/scripts/remove-worktree.sh <树名|AXY-N> [-y]
```

脚本依次完成:工作树移除 → 分配记录释放 → 双库删除(studybuddy_w<N>/studybuddy_agent_w<N>)→ 本地分支删除。

- 主树分支形态:

```bash
git checkout master && git pull --ff-only
git branch -D <branch>   # -D 是预期,见硬门禁 3
```

- DoD:`git worktree list` 无本树;`.worktree-ports` 无本行;`git branch --list <branch>` 为空;主树在 master 且与 origin 拉齐。

## 5. 删除自检清单

逐项核对 [checklist.md](checklist.md)。

## 6. 事件流准出核对

squash merge 后 ai-state-exit workflow 自动追加 exited 事件(解析 (#N) 反查分支 TYPE-N,无编号分支跳过):

```bash
node scripts/ai-state/replay.mjs trace <TYPE-N>
```

- DoD:trace 终态为 exited;缺失时排查 ai-state-exit 运行记录并重跑,禁止手工编辑事件文件。

## 7. 收尾验证与报告

- `git log -1` 显示 squash 提交且带 `(#<N>)` 后缀;主树 status 干净;
- 输出收尾报告:PR 链接、squash commit 摘要、已删除的分支与库、master 新 HEAD、事件流准出核对结果。
