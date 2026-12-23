---
title: ADR-0054：TaskView 手动/AI 任务管理替代 ai-state 事件流
description: 任务编号、依赖与状态流转迁移至 TaskView，不依赖 GitHub Actions 自动写入
---

# ADR-0054：TaskView 手动/AI 任务管理替代 ai-state 事件流

## 状态

已接受

## 日期

2026-12-24

## 背景

ADR-0045（已合并至 [ADR-0018](cicd-github-actions)）采用 `ai-state` 孤儿分支 JSONL 事件流记录 AI 开发任务的登记、依赖、准入与准出，由 GitHub Actions 自动写入。该机制需要为 TaskView 接入额外 CI 执行环境与凭据，且与自托管任务管理平台重复；团队规模 5–10 人，可由 AI/开发者经本地脚本或 MCP 主动登记。

## 决策

1. 废止 `ai-state` 事件流运行时：旧 `ai-state` 分支冻结为只读归档，新流程不再写入。为兼容旧主树 `worktree-pr` 合并 CHORE-15 自身，三个旧 workflow 与 `scripts/ai-state/` 在 CHORE-15 分支暂留，CHORE-15 合并后由紧随的清理任务删除。
2. TaskView 项目 `studdy_buddy` 作为任务状态与依赖唯一真源：状态列映射 `TODO/In Progress/Done` → `pending/admitted/exited`，标题前缀 `[TYPE-N]` 保留外部编号，类型用 `type:<TYPE>` 标签表达。
3. 不引入 GitHub Actions 自动登记、准入、准出，不安装 self-hosted runner，不开放 TaskView 公网入口；状态变更由本地脚本（`scripts/taskview/`）或 MCP 在 AI/开发者触发的流程检查点完成。
4. 依赖通过 TaskView 依赖图表达（上游 → 当前），并在任务 `note` 追加审计行；状态机由脚本校验 `pending → admitted → exited`。
5. 任务编号取 TaskView 现有最大编号与旧事件流基线 `numbering-baseline.json` 的较大值 + 1，历史编号不复用。
6. token 仅保存在本机未入库配置或环境变量中；TaskView 保持本机回环访问（SSH 端口转发）。

## 影响

- 移除 CI 自动写入的可用性与配置成本，状态登记依赖工作树脚本与 AI 按纪律执行；遗漏登记通过脚本硬检查点和 `ready` 队列暴露。
- 旧历史事件保留在冻结分支供审计；TaskView 仅承载切换后的新任务。
- 替代 ADR-0018 中 ai-state 部分与 ADR-0045；其余 CI/CD 决策不变。
- 迁移分两步：CHORE-15 上线 TaskView 流程并暂留旧文件供自合并；清理任务删除旧 workflow、`scripts/ai-state/` 与 `docs/dev/ai-state.md` 及过渡路径配置。