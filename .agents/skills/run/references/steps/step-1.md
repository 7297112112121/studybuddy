# 步骤 1:环境预检

**输入**:目标工作树路径。

## 1.1 查 infra 容器

```bash
docker ps
```

compose.dev.yaml 的 PostgreSQL 17 + Redis 7 容器为常驻基础设施(凭据 studybuddy/studybuddy)。容器缺失或 Exited → 回主树 `pnpm dev:infra` 拉起后复查。

## 1.2 读端口/库名

从**树内 `.env`** 读(唯一执行依据):

- `BETTER_AUTH_URL` → Next 端口(如 `http://localhost:3101` → 3101);
- `AGENT_SERVICE_URL` → agent-service 端口(如 `http://127.0.0.1:8101` → 8101);
- `DATABASE_URL` / `AGENT_STORAGE_URL` → 库名(如 `studybuddy_w<N>` / `studybuddy_agent_w<N>`);
- `REDIS_URL` → Redis db 索引。

与主树 `.worktree-ports` 对应记录行交叉核对,不一致即停,呈报开发者。

## DoD

- infra 容器 Up;
- next 端口 / agent 端口 / 库名 / Redis db 已读出,后续步骤仅以读出值代入,零硬编码。
