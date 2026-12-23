# 步骤 2:合并授权门与收束动作

- 合并授权(squash merge)是外发动作,**必须单独向开发者确认**,不并入其他确认;
- 开发者确认后执行门禁后脚本(直接单命令调用,勿用管道/复合命令包裹):

```bash
bash .agents/skills/worktree-pr/scripts/merge-worktree.sh <树名>
```

脚本自动完成:
- 复核 PR 状态与 CI 全绿(OPEN 时调 `watch-pr.sh`,已 MERGED 时跳过合并继续回收);
- `gh pr merge --squash --subject "<PR标题> (#<PR编号>)" --body <PR正文>`,并以 `gh pr view --json state` 校验 `MERGED`(非 MERGED 不得继续);squash 后本地分支对 git 为「未合并」,删分支用 `-D` 属预期(硬门禁 4);
- `remove-worktree.sh <树名> -y`:工作树移除 → 分配记录释放 → 双库删除(studybuddy_w<N>/studybuddy_agent_w<N>,业务树)→ 本地分支删除 → 远程分支删除(远端无则跳过);docs 树记录行无库编号,跳过删库;
- 基分支拉齐:基分支为 master 时主树在 master 且 `git merge --ff-only origin/master` 拉齐;非 master 时仅拉齐远端引用;
- 准出核对:调用 `node scripts/taskview/transition.mjs exit <TYPE-N> --commit-sha <sha> --evidence "PR #<PR> squash merge"` 登记 TaskView `exited` 并查询状态核对(无编号分支跳过);
- 删除自检清单([../checklist.md](../checklist.md))自动项逐项校验 PASS/FAIL 与收尾报告输出(PR 链接/squash 提交/已删分支库/基分支 HEAD/ready 可准入队列);全部通过输出 `CLOSE_RESULT=done`。

**树回收前置与半程失败恢复**(R-10 晋级,SKILL-9/AXY-46/AXY-47 三连回收失败教训):
- 回收前清理本会话派生的长驻进程(dev server/e2e webServer/自检子进程,按 PID 精确杀,勿通配);
- 脚本报「树不存在」或移除失败(半程)时按清单手动恢复:释放 `.worktree-ports` 行 → `git branch -D <branch>` → 远端分支删除 → 双库 `DROP DATABASE ... WITH (FORCE)`(分条执行);残留 husk 目录待占用方关闭后手删。

主树分支形态(无独立树):脚本不支持,手工执行 `git checkout master && git pull --ff-only`(基分支非 master 时 `git fetch origin <基分支>`)与 `git branch -D <branch>`,准出核对同上。

DoD:`CLOSE_RESULT=done`(或按输出修复 FAIL 项后复核)。
