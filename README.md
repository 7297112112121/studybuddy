# ai-state 事件流

AI 开发准入/准出状态翻转记录（ADR-0045）。本分支为孤儿分支，只承载事件流，不携带源码历史。

- 真源：`events/YYYY-MM.jsonl`（append-only JSONL，月分片，只追加不修改旧行）
- 唯一写入者：CI/门禁；开发者与 AI 只读，禁止手工编辑事件文件
- 读取：`node scripts/ai-state/replay.mjs pending | state [--type <TYPE>] | trace <TYPE-N>`（按 seq 重放折叠）
- 编号分配：`node scripts/ai-state/replay.mjs next-id <TYPE>`（重放 max+1）
- 无需拉到本地：脚本内部 `git fetch origin ai-state` 后经 FETCH_HEAD 直读，本地不 checkout、不留存 ai-state 分支

## 状态翻转

| type | from_state → to_state | 触发 | 写入者 |
| --- | --- | --- | --- |
| task_registered | null → pending | 新任务准入建树后，主会话 `gh workflow run ai-state-register.yml -f task_id=<TYPE-N>` | ci |
| admitted | pending → admitted | PR 门禁（CI）通过，ai-state-admit workflow 自动 | ci |
| exited | admitted → exited | squash merge 进 master，ai-state-exit workflow 自动（解析 (#N) 反查分支 TYPE-N） | ci |

## 任务标识

TYPE-N：AXY(feat 故事)/FIX/REF/PERF/CHORE/DOC/SKILL/CI/UI，与分支类型一一对应，编号缩写表见 [.agents/rules/研发流程纪律.md](https://github.com/7297112112121/studybuddy/blob/master/.agents/rules/研发流程纪律.md)；dependabot 不编号不进事件流。

## 事件字段

`seq, task_id, type, from_state, to_state, stage, commit_sha, evidence_hash, ts, actor`

- `admitted.commit_sha` = PR 头提交；`evidence_hash` = sha256(workflow_run:<run_id>:<head_sha>:success)，可回指 CI 运行记录
- `exited.commit_sha` = master 上的 squash merge 提交
