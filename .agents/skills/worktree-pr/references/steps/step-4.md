# 步骤 4：squash merge、树回收与分支清理

```bash
bash .agents/skills/worktree-pr/scripts/watch-pr.sh <PR号>   # 等 CI 收口:无 pending 且有检查项才返回,输出末行 WATCH_RESULT=green|red
gh pr merge --squash \
  --subject "<PR标题> (#<PR编号>)" \
  --body "<PR正文或提交摘要>"
gh pr view --json state -q .state   # 必须输出 MERGED,才可继续
```

- CI 红绿判定以输出末行 WATCH_RESULT=green|red 标记为准(grep 判定),不依赖退出码——管道/重定向下退出码取末位命令,不可靠;直接调用退出码语义不变(全绿 0/有红 1)。
- CI 红分派:主会话只做失败摘要+根因,机械修复(锁定测试同步/格式化)就地重推,查因写码一律打回属主窗口;CI 监控统一走 scripts/watch-pr.sh,禁现场拼轮询条件。
- 收束段程序性确认项(CI 修复分派/树回收语义/后续建树顺序)合并为一次呈报,单次裁决;**合并授权(squash merge)不并入,必须单独确认**(外发动作)。

- 独立工作树形态(在主树执行;删库/删分支交互按实际需要答 y;非交互自动化(如 AI 会话收束)加 `-y`,调用方须已确认 PR 已合并):

**树回收前置与半程失败恢复**(R-10 晋级,SKILL-9/AXY-46/AXY-47 三连回收失败教训):
- 回收前清理本会话派生的长驻进程(dev server/e2e webServer/自检子进程,按 PID 精确杀,勿通配);
- 脚本报「树不存在」或移除失败(半程)时按清单手动恢复:释放 `.worktree-ports` 行 → `git branch -D <branch>` → 远端分支删除 → 双库 `DROP DATABASE ... WITH (FORCE)`(分条执行);残留 husk 目录待占用方关闭后手删;

```bash
bash .agents/skills/worktree-pr/scripts/remove-worktree.sh <树名|AXY-N> [-y]
```

脚本依次完成:工作树移除 → 分配记录释放 → 双库删除(studybuddy_w<N>/studybuddy_agent_w<N>)→ 本地分支删除。

- 主树分支形态:

```bash
# 基分支为 master 时:
git checkout master && git pull --ff-only
# 基分支为非 master 工作分支时:该分支被其属主树占用,主树不 checkout,仅拉齐远端
git fetch origin <基分支>
git branch -D <branch>   # -D 是预期,见硬门禁 3
```

- DoD:`git worktree list` 无本树;`.worktree-ports` 无本行;`git branch --list <branch>` 为空;主树收尾:基分支为 master 时在 master 且与 origin 拉齐,非 master 时停在 master 且基分支已推送拉齐。
