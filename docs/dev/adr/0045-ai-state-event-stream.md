---
title: ADR-0045：AI 开发状态事件流（ai-state 孤儿分支）替代分支状态看板
description: append-only JSONL 事件流,CI 唯一写入者
---

# ADR-0045：AI 开发状态事件流（ai-state 孤儿分支）替代分支状态看板

## 状态

已接受

## 日期

2026-12-15

## 背景

- 静态 rules 纪律之外需要可审计的准入/准出状态翻转记录。
- 分支状态看板以 Markdown 表格人工登记,机器不可靠读、无轨迹、登记 PR 噪声大。

## 决策

1. 独立孤儿分支 `ai-state` 承载状态事件流,不携带源码历史;`master` 只放代码,任何代码 PR diff 不得出现事件文件。
2. 事件流 append-only JSONL,月分片 `events/YYYY-MM.jsonl`,只追加不修改旧行。
3. 事件字段固定 10 项:`seq, task_id, type, from_state, to_state, stage, commit_sha, evidence_hash, ts, actor`。
4. 类型与状态机:`task_registered` null→pending、`admitted` pending→admitted、`exited` admitted→exited。
5. 写入者唯一为 CI/门禁:`ai-state-register` workflow_dispatch 登记、`ai-state-admit` 监听 CI 通过、`ai-state-exit` 监听 master push(squash merge);全部经 `scripts/ai-state/append-event.mjs` 的 git plumbing + force-with-lease CAS 追加,共享 `ai-state-write` concurrency 串行队列;人工与 AI 只读,直接编辑事件文件禁止。
6. `admitted` 的 `commit_sha`=PR 头提交、`evidence_hash`=CI run 标识摘要;`exited` 的 `commit_sha`=squash commit。task_id 从分支名解析 AXY-N,非 AXY 分支不进事件流。
7. 不引入投影/读模型文件,AI 读取直接重放:`scripts/ai-state/replay.mjs`(state/pending/trace)。
8. 分支状态看板退役,准入/准出改走事件流;分支占用仍与 `git worktree list` 双查。
9. 修订 ADR-0022 边界:ai-state 三个 workflow 持 `contents: write`,仅用于事件流分支推进,不接触任何机密。

## 修订

- 2026-12-16:决策 6 修订——task_id 从 AXY-N 扩为 TYPE-N(AXY/FIX/REF/PERF/CHORE/DOC/SKILL/CI/UI,与分支类型一一对应;dependabot 不编号不进事件流),全类型任务进事件流;非 feat 类型编号经 `replay.mjs next-id <TYPE>` 重放 max+1 分配(建树前),分支名 `<type>/<ID>-<slug>`;register/exit/admit 的分支解析与校验同步放宽,解析不到编号即跳过。

## 备选方案

### 保留看板 + 事件流并存
- 优点:改动半径小。
- 缺点:双真源漂移,登记双重维护。
- 否决原因:两套状态必然不一致。

### 投影/读模型文件
- 优点:读取快。
- 缺点:可被手改,破坏审计。
- 否决原因:1000 条线性重放毫秒级,无需投影。

### 数据库承载状态
- 优点:强一致。
- 缺点:状态离开仓库,审计与权限绕行 CI。
- 否决原因:事件流须与代码同源可回放。

## 后果

### 正面
- 状态可审计:任意 task_id 全轨迹可重放,与 CI run/commit 双向可回溯。
- 代码 PR 历史干净,登记零 PR 噪声。

### 负面
- 三个 workflow 持写权限,进 CI 审查面。
- 事件流损坏需人工处置(坏行不可改,append-only)。

### 风险
- workflow_run 反查 PR 的 GitHub 怪癖(如 fork PR pull_requests 为空)——已用 gh 反查兜底,查不到即跳过。
- CAS 竞态由串行队列消除,重试仅兜底。
