# 步骤 4:冒烟验证与三坑排障

**输入**:next 端口、agent 端口。

## 4.1 冒烟三关(全绿才算启动完成)

1. `curl http://127.0.0.1:<agent端口>/health` → 200;
2. `curl http://localhost:<next端口>/api/chat/agents` → 200;
3. 打开工作台(`http://localhost:<next端口>`),渲染正常且**无「学习伙伴装载失败」**。

任一关红 → 进入 4.2 排障,禁止跳过冒烟交付。

## 4.2 三坑排障对照

| 症状 | 定位 | 处置 |
| --- | --- | --- |
| `/api/chat/agents` 500「学习伙伴装载失败」;agent 日志 `/agent/` 503 LOAD_FAILED | 坑②:`NEXT_INTERNAL_URL` 缺失 | 按 step-3 §3.1 补齐,**重启 agent-service**(source 才会带入新值) |
| `pnpm dev` 报 "Invalid project directory" | 坑①:带 `--` 传 `-p` | 改 `pnpm dev -p <next端口>` |
| `./.venv/...` 报 127 / 找不到 python | 坑③:venv 路径错 | `cd agent-service` 后用目录内 `./.venv/Scripts/python.exe`,禁止 `../.venv` |
| 业务接口 500 且库无表 | 迁移漏跑 | 回 step-2 §2.2 重跑 `pnpm db:migrate` |

## 闭环状态流转

- 排障后须重跑冒烟三关,不因单项修复视为完成;
- 排障两轮仍红 → 停双服务,呈报开发者(附 agent-service 日志与三关实际输出),不擅自扩大改动。

## DoD

- 三关全绿,汇报:树路径、双服务端口、冒烟结果。
