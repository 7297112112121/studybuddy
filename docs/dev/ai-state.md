---
title: ai-state 事件流
description: AI 开发状态翻转记录的使用与审计
---

# ai-state 事件流

AI 开发准入/准出状态翻转的唯一记录载体（ADR-0045），替代分支状态看板。

## 真源与写入者

- 真源:孤儿分支 `ai-state` 的 `events/YYYY-MM.jsonl`,append-only JSONL。
- 唯一写入者:CI/门禁。人工与 AI 只读,禁止直接编辑事件文件。
- 事件 10 字段:`seq, task_id, type, from_state, to_state, stage, commit_sha, evidence_hash, ts, actor`。
- 状态机:`task_registered` null→pending、`admitted` pending→admitted、`exited` admitted→exited;`deps_declared` 为非翻转型侧记事件(from/to null,不改状态),依赖真源唯一载体——deps 清单存 `stage` 字段(逗号分隔 TYPE-N),append-only last-wins(重声明覆盖)。
- task_id 收 TYPE-N(AXY/FIX/REF/PERF/CHORE/DOC/SKILL/CI/UI,编号缩写表见研发流程纪律),全类型任务进事件流;dependabot 无编号不进。
- 编号分配:feat 用故事池 AXY-N,其余经 `replay.mjs next-id <TYPE>` 重放 max+1,建树前分配;分支名 `<type>/<ID>-<slug>`。

## 触发方式

| 事件 | 触发 | 执行者 |
| --- | --- | --- |
| task_registered | 编号分支远端 push(on: create)自动登记;漏触发兜底:`gh workflow run ai-state-register.yml -f task_id=<TYPE-N>` | CI(主会话经 worktree-create 步骤 4 核对) |
| deps_declared | 依赖声明登记:`gh workflow run ai-state-register.yml -f task_id=<TYPE-N> -f depends_on=<逗号分隔 TYPE-N>` | CI(建树前/故事批准后登记;last-wins,重声明即覆盖) |
| admitted | PR 门禁(CI)通过,自动 | ai-state-admit workflow(workflow_run 监听 CI) |
| exited | squash merge 进 master,自动 | ai-state-exit workflow(解析 (#N) 反查分支 TYPE-N) |

## 读取(重放,不引入投影文件)

```bash
node scripts/ai-state/replay.mjs pending                  # 待准入任务,按登记先后
node scripts/ai-state/replay.mjs ready                    # 可准入队列:pending + deps 图,上游全准出才放行(含阻塞原因;无 deps 声明退化 pending)
node scripts/ai-state/replay.mjs state --type FIX         # 按类型过滤当前状态
node scripts/ai-state/replay.mjs trace AXY-42             # 单任务完整轨迹
node scripts/ai-state/replay.mjs next-id FIX              # FIX 类型下一个编号(重放 max+1)
```

标准读取流程:`git fetch origin ai-state` → 按 seq 重放 → 对每个 task_id 取最后一条翻转型事件的 `to_state` → 筛 pending → 依赖判定取各任务最后一条 `deps_declared` 的 `stage` 清单(last-wins),上游全 exited 才可准入。

## 审计

- 任意 task_id 全轨迹:`replay.mjs trace`,事件内 `commit_sha`/`evidence_hash` 可回指 PR 提交与 CI run。
- `evidence_hash` = sha256(`workflow_run:<run_id>:<head_sha>:success`),回溯时按 run_id 查 CI 运行记录比对。

## 运维约束

- 初始化(一次性,主树执行,推送前经开发者批准):`bash scripts/ai-state/init-orphan-branch.sh --push`。
- 写入串行:三个 workflow 共享 `ai-state-write` concurrency 队列;脚本内置 force-with-lease CAS 兜底重试。
- 登记与取号先查后做:`task_registered` 登记与 `next-id` 取号前先 `node scripts/ai-state/replay.mjs state` 核对在册状态,防重复登记(workflow 空跑与状态机拒绝都是浪费)。
- register 校验拒绝(task_id 语法不识别):workflow 文件一律从 master 读取,新语法须先合并进 master 再登记,不得绕行手工编辑事件文件。
- 流重建(开发者批准):删远端 `ai-state` 重推空流(init-orphan-branch.sh --push),重写 README 后按序重登记;引导期备案:DOC-1(#197 编号机制自身)合并时 exit 因未登记拒绝一次,其登记与 admitted/exited 经本分支后续 PR 的 CI 链完成。
- 分支占用唯一事实源:事件流与 `git worktree list` 双查。
- 自验收:`node scripts/ai-state/self-check.mjs`。
