# 步骤 2:依赖安装与数据库迁移

**输入**:步骤 1 读出的端口/库名。

## 2.1 agent-service 依赖

```bash
cd services/agent-service && uv sync --system-certs
```

`uv sync --system-certs` 会按 lockfile 建齐自身目录内 `.venv`(步骤 3 的启动 venv 即此处产物,禁止在树根另建)。

## 2.2 数据库迁移

树根执行:

```bash
pnpm db:migrate
```

**新树库必空,必须迁移**;跳过迁移 → 业务接口 500。迁移目标为步骤 1 读出的 `studybuddy_w<N>`,误连其他库即停。
建树脚本已在依赖安装后自动执行迁移与种子 SQL(`.agents/skills/worktree-create/scripts/dev-user.sql`,种子账户 `海渝` / `123456asd`);若建树用了 `--no-install` 或迁移/种子自检 FAIL,树根补跑:

```bash
pnpm db:migrate
docker exec -i studybuddy-postgres psql -U studybuddy -d "studybuddy_w<N>" -v ON_ERROR_STOP=1 < .agents/skills/worktree-create/scripts/dev-user.sql
```



## DoD

- `uv sync --system-certs` 无报错,`agent-service/.venv` 存在;
- `db:migrate` Applied 成功。
