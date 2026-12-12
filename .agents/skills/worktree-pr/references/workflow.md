# worktree-pr 工作流细则

## 1. 前置检查

- 独立工作树形态:`git worktree list` 确认树存在;`git -C <树路径> status --short` 干净(不干净走硬门禁 1);
- 主树分支形态(无独立树):主树 `git status --short` 干净、当前分支非 master;
- `gh auth status` 可用;远程为 origin(基分支固定 master);
- 读分支状态看板(路径按 AGENTS.md「纪律绑定」解析):确认本工作行在册且状态为待收束(不在册先按 worktree-create 步骤 3 补准入;仍为进行中先以看板小 PR 置待收束,再收束);
- DoD:形态判定完成(独立树 / 主树分支),检查全过。

## 2. 推送并提交 PR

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
| CI 未通过                                    | `gh pr checks` 看失败项,修复后 push(新提交自动进同一 PR),再等绿灯                   |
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

## 6. 看板准出(独立小 PR)

主树执行,与 worktree-create 步骤 3 同款小 PR 流程:

```bash
git checkout master && git pull --ff-only
git checkout -b chore/board-<slug>-remove
# 删除 <分支状态看板路径> 中本工作行(路径按 AGENTS.md「纪律绑定」解析)
git add <分支状态看板路径> && git commit -m "docs: 分支状态看板准出 <slug>"
git push -u origin chore/board-<slug>-remove
gh pr create --base master --title "docs: 分支状态看板准出 <slug>" --body "<准出行>"
gh pr checks --watch && gh pr merge --squash --delete-branch
git checkout master && git pull --ff-only
```

- DoD:origin/master 的看板不含本行。

## 7. 收尾验证与报告

- `git log -1` 显示 squash 提交且带 `(#<N>)` 后缀;主树 status 干净;
- 输出收尾报告:PR 链接、squash commit 摘要、已删除的分支与库、master 新 HEAD、看板准出 PR。
