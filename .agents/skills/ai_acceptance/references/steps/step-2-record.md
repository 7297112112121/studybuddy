# 步骤 2：真实录制（record）

**输入**：步骤 1 完成，且开发者已明确批准真实模型 API 调用。

**动作**：

1. 后台启动录制代理（使用 agent-service 的 Python 环境）：

```bash
agent-service/.venv/Scripts/python.exe .agents/skills/ai_acceptance/scripts/ai-acceptance/cli.py proxy \
  --mode record --scenario <scenario> --scenario-dir reports/ai-acceptance/<scenario> \
  --upstream <upstream> --auth reports/ai-acceptance/<scenario>/authorization.json \
  --operator human|ai --purpose acceptance|ai-self-test --port <代理端口>
```

2. 确认代理监听（`/health` 无关；端口可访问即可）且日志无启动错误；再执行本次 AI 功能验收操作（人工经页面，或 AI 以 Playwright/接口脚本驱动，操作者与用途须与启动参数一致）。
3. 验收完成后检查落盘：`reports/ai-acceptance/<scenario>/` 下应有 `manifest.json`（operator/mode/计数）、`recording.jsonl`（完整模型请求/响应含流式分片与工具调用，凭据头已剥离）、`events.jsonl`（EV-01/02/03）、`live-calls.json`（真实调用计数 ≤ `max_live_calls`）。
4. 停止代理；若进程被强杀遗留 `.scenario.lock`，确认无进程占用后再清理。**模型配置 `baseUrl` 在后续回放/补录完成前保持指向代理；全部结束后按步骤 1 记录恢复原值**。

**DoD**：录制文件条目完整、计数未超上限、操作者/用途正确、录制文件不含密钥；模型配置原值已记录。

**异常回流**：权限拒绝（403 `AUTHORIZATION_DENIED`）或超限 → 停止并报告开发者；上游异常/流中断 → 代理不写半成品，回报错误摘要，不自行重试真实调用。