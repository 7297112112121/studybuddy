# 步骤 3:服务启动

**输入**:next 端口、agent 端口(步骤 1 读出)。

## 3.1 补 NEXT_INTERNAL_URL(坑②)

树内 `.env` 五项**不含** `NEXT_INTERNAL_URL`。检查缺失则追加:

```bash
NEXT_INTERNAL_URL=http://127.0.0.1:<next端口>
```

缺失时 agent-service 的 next_client 会话校验回调打向默认 `127.0.0.1:3000` → `/agent/` 503 LOAD_FAILED → 前端「学习伙伴装载失败」。

## 3.2 起 agent-service(坑③)

CLI 直启必须先加载 `.env`(REF-4 起位于 `../../.env`,venv 在 services/agent-service 目录内):

```bash
cd services/agent-service && set -a && source ../../.env && set +a && ./.venv/Scripts/python.exe -m uvicorn app:app --port <agent端口>
```

后台运行,记录日志位置。VS Code launch.json 的 envFile 配置可规避 source,但 CLI 直启必须 `set -a && source ../.env && set +a` 先加载。

## 3.3 起 Next dev(坑①)

树根执行,**不带 `--`**:

```bash
pnpm dev -p <next端口>
```

带 `--`(`pnpm dev -- -p 3100`)会被 next 当参数终结符,`-p` 落成目录参数报 "Invalid project directory"(worktree-create 输出里带 `--` 的提示不可照抄)。

## DoD

- agent-service 与 Next 均监听读出端口,启动日志无 ERROR。
