# 步骤 4：诊断包聚合与定位

**输入**：场景目录已有 `manifest.json` 与 `recording.jsonl`；可选会话消息导出与 UI 证据目录。

**动作**：

1. 取会话消息（只读既有接口，不新增端点）：用当前登录 Cookie 经 `GET /api/chat/messages?agentId=<id>&sessionId=<id>` 读取并保存为 JSON 文件（如 `reports/ai-acceptance/_logs/<scenario>-session.json`）；非会话链路可跳过。UI 证据见 `--ui-artifacts`（AI 驱动时放 Playwright trace/截图/console，可选）。
2. 生成诊断包（只读聚合，不修改源文件）：

```bash
agent-service/.venv/Scripts/python.exe .agents/skills/ai_acceptance/scripts/ai-acceptance/cli.py bundle \
  --scenario-dir reports/ai-acceptance/<scenario> --out reports/ai-acceptance/<scenario>/bundle-<ts> \
  [--session-file <会话导出.json>] [--ui-artifacts <UI证据目录>]
```

3. AI 读取顺序：`manifest.json`（场景/操作者/模式/会话是否包含/UI 清单）→ `events.jsonl`（EV 事件与失败原因）→ `recording.jsonl`（模型请求原文、工具定义/调用、流式与工具响应，已脱敏）→ `session.json`（会话消息）→ `ui/`（如存在）。据此定位并复现问题，再回步骤 3 回放验证。
4. 诊断包与源材料均留在本机 `reports/`（gitignored），不得提交版本库或外发；向开发者汇报结论与证据路径。

**DoD**：诊断包含模型往来、工具动作、会话事件/消息与操作者标记（无会话链接路则 `session_included=false`）；源文件哈希/内容未被修改；未泄露密钥。

**异常回流**：场景目录/`recording.jsonl`/`manifest.json` 缺失 → CLI 非 0 退出并给出原因，补齐输入后重试；会话指定但读取失败 → 不生成半成品包，回报失败原因。