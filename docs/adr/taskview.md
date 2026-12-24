---
title: TaskView 任务管理
description: AI 开发任务登记、依赖与状态流转
---

# TaskView 任务管理

TaskView 是 AI 开发任务状态与依赖的唯一真源，替代已冻结的 `ai-state` 事件流（ADR-0054，原 ADR-0045/ADR-0018 中 ai-state 部分废止）。

## 真源与约定

- 项目：`study-buddy`（可用 `TASKVIEW_GOAL_NAME` / `TASKVIEW_GOAL_ID` 覆盖）。
- 状态列映射：`TODO` → `pending`、`In Progress` → `admitted`、`Done` → `exited`；列名不同时用 `TASKVIEW_STATUS_PENDING/ADMITTED/EXITED` 覆盖。
- 任务标题：`[TYPE-N] <slug>`；类型标签：`type:<TYPE>`（`AXY/FIX/REF/PERF/CHORE/DOC/SKILL/CI/UI`）。
- 状态机：`pending → admitted → exited`；`admitted` 在 PR 的 CI 全部通过后登记，`exited` 在 squash merge 后登记。
- 依赖图：上游任务 → 当前任务（TaskView 箭头方向表示“后者依赖前者”）；`Deps` 同时追加到任务 `note` 作为可读快照。
- 所有状态变更由 AI/开发者经本地脚本或 MCP 执行，不依赖 GitHub Actions；禁止直接修改 TaskView 数据库。

## 本机配置

token 只保存在本机未入库文件（推荐 `~/.studybuddy/taskview.env`）或环境变量：

```text
TASKVIEW_URL=http://127.0.0.1:4501
TASKVIEW_API_TOKEN=<TaskView API token>
# 可选
TASKVIEW_GOAL_NAME=study-buddy
TASKVIEW_GOAL_ID=4
```

token 最小权限集：`component_can_watch_content`、`component_can_add_tasks`、`task_can_watch_note`、`task_can_watch_tags`、`task_can_access_history`、`task_can_edit_note`、`task_can_edit_tags`、`task_can_edit_status`、`kanban_can_view`、`kanban_can_manage`、`graph_can_view`、`graph_can_manage`。

本地脚本默认读取 `~/.studybuddy/taskview.env`（兼容 `~/.studdybuddy/taskview.env`），也可通过 `TASKVIEW_ENV_FILE` 指定。

## 命令

```bash
node scripts/taskview/query.mjs state [--type FIX] [--json]
node scripts/taskview/query.mjs pending [--type FIX] [--json]
node scripts/taskview/query.mjs ready [--type FIX] [--json]
node scripts/taskview/query.mjs status AXY-68
node scripts/taskview/query.mjs trace AXY-68 [--json]

node scripts/taskview/numbering.mjs next-id FIX

node scripts/taskview/register.mjs --task-id AXY-68 --slug example \
  [--depends-on AXY-66,AXY-67] [--branch feat/AXY-68-example] [--actor <name>]

node scripts/taskview/transition.mjs admit AXY-68 \
  [--commit-sha <sha>] [--evidence <text>] [--actor <name>]
node scripts/taskview/transition.mjs exit AXY-68 \
  [--commit-sha <sha>] [--evidence <text>] [--actor <name>]

node scripts/taskview/self-check.mjs
```

- `register` 创建 `pending` 任务、绑定类型标签并同步依赖；重复执行幂等，已准出任务拒绝登记。
- `transition admit` 仅允许 `pending → admitted`，`transition exit` 仅允许 `admitted → exited`；重复执行幂等，禁止跳转。
- 编号取 TaskView 现有最大值与 `numbering-baseline.json` 基线的较大值 + 1，旧编号不复用。
- 审计信息以 `[taskview] event=... | actor=... | ts=...` 段落追加到任务 `note`，并保留 TaskView 历史记录。

## 工作树流程衔接

- 建树：`new-worktree.sh` 取号并核对占用后，调用 `register.mjs` 登记 `pending`。
- 收束：`close-worktree.sh` 在 CI 全绿后调用 `transition.mjs admit`；`merge-worktree.sh` 在 squash merge 后调用 `transition.mjs exit` 并核对状态。
- 依赖声明：建树时 `--depends-on` 或后续再次 `register.mjs --depends-on`（last-wins，覆盖旧依赖边）。

## 故事 graph 镜像

- 真源：`docs/user-story/AXY-*/story.md` 与 `docs/admin-story/AXY-*/story.md` frontmatter 的 `role/status/depends/epic/priority/points`（契约见 product_story 技能 `templates/user-story.md`；role: student/admin 决定真源所在目录）；TaskView 依赖图是投影，不手工维护。
- 同步命令：`node scripts/taskview/mirror-stories.mjs [--dry-run] [--json]`；幂等，改故事后重跑即同步。
- 行为：故事有文档、TaskView 无任务 → `register` 补建 pending 并写入故事正文；已有任务（任意状态，含 exited）→ 校验 slug 一致后回写依赖边、同步 `story:<status>`/`epic:<主题>` 标签（缺则打、多则摘，`draft` 不打 story 标签）；`--dry-run` 只读预检。
- 状态语义：`status` 是产品状态（draft/approved/deferred/wont-do），与执行状态（pending/admitted/exited）正交；图上「要做」= `story:approved` 且未 exited，「不做」= `story:wont-do`/`story:deferred`。
- 范围：镜像只管 AXY 用户故事；DOC/CHORE/FIX/SKILL/CI/UI/PERF/REF 是工作项，进看板不进故事图。

## 历史归档

旧 `ai-state` 孤儿分支冻结为只读归档，新流程不再写入；旧 workflows、`scripts/ai-state/` 与 `docs/dev/ai-state.md` 已由 CHORE-16 移除。`numbering-baseline.json` 保存切换时各类型历史最大编号。