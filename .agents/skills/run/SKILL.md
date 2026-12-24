---
name: run
description: 当需要启动/验证工作树全栈环境(Next dev + agent-service + PG/Redis infra)时使用——按已验证顺序完成依赖安装、数据库迁移、双服务启动与冒烟验证,替代每次现推。触发语如「启动这个树」「把全栈跑起来」「验证工作栈环境」。生产构建(pnpm build/start)、测试执行、worktree 创建与收束不在本技能范围。
---

# 启动技能(run)

## 定位

工作树全栈启动的已验证路径(UI-1 树 2026-12-18 实跑验证):依赖 → 迁移 → agent-service → Next dev → 冒烟。端口/库名不硬编码,一律从 `.worktree-ports` 与树内 `.env` 读取。

## 开始时声明

「我正在使用 run 技能启动工作树全栈环境,先读端口与库名再动手。」

## 硬门禁(HARD-GATE)

1. **端口/库名禁止硬编码**:一律从主树 `.worktree-ports` 与树内 `.env` 读取,worktree-create 输出仅为参考;
2. **启动顺序不可乱序**:未 `uv sync --system-certs` 禁止起 agent-service,未 `db:migrate` 禁止起业务(新树库必空);
3. **`pnpm dev` 传端口不带 `--`**:带 `--` 会把 `-p` 落成目录参数报 "Invalid project directory";
4. **agent-service 必须用自身目录内 venv**:`cd services/agent-service && ./.venv/Scripts/python.exe`,写 `../.venv` 会 127;
5. **冒烟三关全绿才算启动完成**:`/health` 200 + `/api/chat/agents` 200 + 工作台渲染无「装载失败」,不许跳过冒烟交付。

## 工作流

| 步骤 | 一句话 | 细则 |
| --- | --- | --- |
| 1 | 环境预检:infra 容器与端口/库名读取 | [references/steps/step-1.md](references/steps/step-1.md) |
| 2 | 依赖安装与数据库迁移 | [references/steps/step-2.md](references/steps/step-2.md) |
| 3 | 服务启动:agent-service 与 Next dev | [references/steps/step-3.md](references/steps/step-3.md) |
| 4 | 冒烟验证与三坑排障 | [references/steps/step-4.md](references/steps/step-4.md) |

## 合理化对照表

| 借口 | 裁决 |
| --- | --- |
| worktree-create 输出带 `pnpm dev -- -p`,照抄 | 实跑验证 `--` 使 `-p` 落成目录参数报错;用 `pnpm dev -p <端口>` |
| .env 五项齐了,不必补 NEXT_INTERNAL_URL | 五项不含它;缺失时 `/agent/` 503 LOAD_FAILED → 前端「学习伙伴装载失败」 |
| 用上层 venv 起 agent-service | venv 在 agent-service 目录内,`../.venv` 会 127 |
| 新树库看起来有表,跳过迁移 | 新树库必空,未迁移业务接口必 500 |
| 冒烟只看 `/health` | `/health` 不校验 agent 回调链;须 `/api/chat/agents` 与工作台渲染双确认 |

## 关联技能

- 前置:worktree-create(树创建与端口/库名分配)。
- 后置:worktree-pr(收束);服务停止与测试执行不归本技能。
