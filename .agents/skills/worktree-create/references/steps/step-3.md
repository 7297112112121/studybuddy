# 步骤 3：建分支建树

- 先拉齐本地 master:主树停在非 master 分支时 `git fetch origin master:master`;主树在 master 则 `git pull --ff-only`;
- 跑脚本(分支创建即在此完成,禁止另行 checkout 建支):

```bash
bash .agents/skills/worktree-create/scripts/new-worktree.sh AXY-N <slug>        # feat/AXY-N-<slug>,分配端口/库
bash .agents/skills/worktree-create/scripts/new-worktree.sh docs:DOC-N-<slug>   # docs/DOC-N-<slug>,纯文档树,不分端口/库
bash .agents/skills/worktree-create/scripts/new-worktree.sh chore:CHORE-N-<name> # chore/CHORE-N-<name> 等通用前缀,分配端口/库
```

- 脚本自动完成:基于最新 master 建分支与树 → 分配端口/库名/Redis db → 写 .env 五项 → 登记 .worktree-ports;
- 建树后 push 分支,远端新分支触发 create 事件自动登记 task_registered:

```bash
git push -u origin <branch>
```

- DoD:脚本输出树路径/端口/库名,无报错;分支已推送远端。
