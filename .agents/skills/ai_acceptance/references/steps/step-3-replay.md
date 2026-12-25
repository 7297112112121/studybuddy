# 步骤 3：离线回放与授权补录（replay / backfill）

**输入**：已完成的 `recording.jsonl` 与 `manifest.json`；模型配置 `baseUrl` 仍指向代理端口。

**动作**：

1. 后台启动回放代理（无需 `--auth`/`--upstream`；传入操作者便于事件标注）：

```bash
agent-service/.venv/Scripts/python.exe .agents/skills/ai_acceptance/scripts/ai-acceptance/cli.py proxy \
  --mode replay --scenario <scenario> --scenario-dir reports/ai-acceptance/<scenario> \
  --operator ai --purpose ai-self-test --port <代理端口>
```

2. 在回放模式下重跑验收操作（AI 可经新会话/新数据重走同一流程；会话标识等易变字段已脱敏归一）。核对：响应与录制一致（含流式输出与工具调用）；`live-calls.json` 计数不变；`events.jsonl` 写入 EV-04/EV-05 结果。
3. 失败处置（fail-closed，禁止绕过）：
   - `502` + 响应头 `x-ai-acceptance-result: mismatch` / 响应体 `REPLAY_MISMATCH`：有未消费候选且请求与录制不同（如提示词/工具定义改动），读取 `diff` 字段差异定位；不得切 `record` 重录绕过。
   - `502` + `x-ai-acceptance-result: missing` / `REPLAY_MISSING`：无匹配录制，读取 `summary`（脱敏请求摘要）回报；不得回落真实调用。
   - `403` + `AUTHORIZATION_DENIED`：授权清单拒绝（原因见 `reason`：`MODEL_NOT_ALLOWED`、`SCENARIO_MISMATCH`、`UPSTREAM_MISMATCH`、`INVALID_OPERATOR`、`INVALID_PURPOSE`、`BACKFILL_NOT_ALLOWED`、`LIVE_CALL_LIMIT_EXCEEDED`），停止并报告。
4. **授权补录**（仅当开发者授权清单允许 `allow_backfill` 且仍在额度内）：将启动参数改为 `--mode backfill --auth <清单> --upstream <upstream> --operator ... --purpose ...`，已录制请求仍走回放，仅缺失请求真实调用并追加录制（EV-06），超限拒绝（EV-07）。
5. 停止代理；全部回放/诊断结束后恢复模型配置 `baseUrl` 原值。

**DoD**：回放期间真实模型调用计数为 0（或补录调用数在授权上限内且逐笔可追溯）；失配/缺失有明确证据；模型配置已恢复。

**异常回流**：实现缺陷（非请求变化）→ 停手记录证据转 `bug_fix`，不在本技能修改产品代码/测试断言。