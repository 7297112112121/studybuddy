# 步骤 2:一条脚本建树

主树执行(分支创建即在此完成,禁止另行 checkout 建支):

```bash
bash .agents/skills/worktree-create/scripts/new-worktree.sh AXY-N <slug>             # feat/AXY-N-<slug>,分配端口/库
bash .agents/skills/worktree-create/scripts/new-worktree.sh docs:worktree-flow-audit # 自动取号 docs/DOC-<N>-worktree-flow-audit,docs 树不分端口/库
bash .agents/skills/worktree-create/scripts/new-worktree.sh docs:DOC-25-<slug>       # 带编号直接用(兼容旧用法)
bash .agents/skills/worktree-create/scripts/new-worktree.sh skill:<slug>             # 自动取号 skill/SKILL-<N>-<slug>,分配端口/库
```

- 选项:`--no-push` 跳过推送与 TaskView 登记;`--no-install` 跳过依赖安装与迁移/种子;末位可选 `<基分支>`(默认 master,非 master 须步骤 1 开发者批准);
- 未带编号的 `<prefix>:<slug>` 经 `taskview/numbering.mjs next-id <TYPE>` 自动取号;带 `<TYPE>-N-<slug>` 直接使用。

脚本自动完成(不必手工执行):
- 前置占用双查:分支/树名 `git worktree list` 核对 + TaskView 任务状态核对(已准出/已准入在途拒绝,pending 允许);
- 基分支拉齐:`git fetch origin <基分支>`,主树位于基分支时 `git merge --ff-only origin/<基分支>`,新分支以 `origin/<基分支>` 为最新起点(无需手工 `git pull`/`git fetch`);
- 建分支建树;业务树分配端口/库名/Redis db(端口池 3100-3109/8100-8109,库名 studybuddy_w<N>/studybuddy_agent_w<N>,Redis db 取未用最小编号;PG/Redis 共享 compose.dev.yaml infra)、写 `.env` 五项、登记 `.worktree-ports`(末列基分支,收束侧回读作 PR 目标);docs 树写记录行(端口/库列空,第 6 列基分支);
- 业务树 `pnpm install --frozen-lockfile` 与 agent-service 内 `uv sync --system-certs`;
- 业务树依赖安装后按本树 `.env` 执行 `pnpm db:migrate`,再经 `docker exec psql` 幂等执行 `.agents/skills/worktree-create/scripts/dev-user.sql` 写入种子账户(用户名 `海渝`,密码 `123456asd`,供本地登录与验收使用);`--no-install` 时跳过,安装依赖后按 run 技能步骤 2 补跑迁移与种子;
- 推送分支后调用 `node scripts/taskview/register.mjs --task-id <TYPE-N> --slug <slug> --branch <branch>` 登记 `pending` 任务并核对;
- 末尾输出自检 PASS/FAIL(主树判定/占用双查/基分支拉齐/记录行/.env 五项/依赖安装/迁移与种子/推送/登记)。

DoD:脚本无报错且输出「自检全过」。
