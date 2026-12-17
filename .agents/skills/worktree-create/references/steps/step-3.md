# 步骤 3：建分支建树

- 先拉齐基分支(默认 master):基分支为 master 时,主树停在非 master 分支则 `git fetch origin master:master`,主树在 master 则 `git pull --ff-only`;基分支为其他工作分支时 `git fetch origin <基分支>` 并核对该分支与远端拉齐;
- 跑脚本(分支创建即在此完成,禁止另行 checkout 建支;末位可选参数 <基分支> 指定基分支,默认 master,非 master 须经步骤 2 开发者批准):

```bash
bash .agents/skills/worktree-create/scripts/new-worktree.sh AXY-N <slug>        # feat/AXY-N-<slug>,分配端口/库
bash .agents/skills/worktree-create/scripts/new-worktree.sh docs:DOC-N-<slug>   # docs/DOC-N-<slug>,纯文档树,不分端口/库
bash .agents/skills/worktree-create/scripts/new-worktree.sh chore:CHORE-N-<name> # chore/CHORE-N-<name> 等通用前缀,分配端口/库
```

- 脚本自动完成:基于基分支建分支与树 → 分配端口/库名/Redis db → 写 .env 五项 → 登记 .worktree-ports(末列基分支,收束侧回读作 PR 目标);
- 端口分配:主 3000/8000,E2E 用 E2E_PORT;PG/Redis 共享 compose.dev.yaml infra,按库名 studybuddy_w<N>/studybuddy_agent_w<N> 与 Redis db 索引隔离;
- 建树后 push 分支,远端新分支触发 create 事件自动登记 task_registered:

```bash
git push -u origin <branch>
```

- DoD:脚本输出树路径/基分支/端口/库名,无报错;分支已推送远端。
