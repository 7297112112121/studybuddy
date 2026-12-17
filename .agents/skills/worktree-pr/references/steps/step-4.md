# 步骤 4：squash merge、树回收与分支清理

```bash
bash .agents/skills/worktree-pr/scripts/watch-pr.sh <PR号>   # 等 CI 收口:无 pending 且有检查项才返回,全绿 0/有红 1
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
