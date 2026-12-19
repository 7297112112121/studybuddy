# 步骤 1：准备场景、授权清单与模型配置

**输入**：开发者批准的验收任务（场景标识、允许的模型配置/模型、上游地址、真实调用上限、是否允许补录），以及本树端口/库名。

**动作**：

1. 确认本树全栈环境已按 `run` 技能启动；从主树 `.worktree-ports` 与树内 `.env` 读取端口，不硬编码。选定安全的场景标识（`[A-Za-z0-9][A-Za-z0-9._-]*`，如 `axy53-acceptance`），场景目录为 `reports/ai-acceptance/<scenario>/`（本机、不入库）。
2. **授权清单由开发者写入或确认**：参照 `templates/authorization.json` 生成 `reports/ai-acceptance/<scenario>/authorization.json`，字段包括 `scenario`、`task`、`model_config`、`allowed_models`、`upstream`、`max_live_calls`、`allow_backfill`。AI 不得自行填写/修改授权内容；缺清单时列出字段请开发者确认。
3. 配置管理端模型配置指向本地代理：`baseUrl` 设为 `http://127.0.0.1:<代理端口><原 provider 路径前缀>`（例如上游 `https://open.bigmodel.cn` 的 `/api/paas/v4` 路径对应 `http://127.0.0.1:8130/api/paas/v4`）；`upstream` 授权值必须是上游 origin（如 `https://open.bigmodel.cn`）；`providerType` 选择支持 `baseUrl` 的凭据类型，模型 ID 必须命中 `allowed_models`。**先记录原始 `baseUrl` 以便验收结束恢复**。
4. 确定本次运行的 `--operator`（人工驱动 `human` / AI 代操作 `ai`）与 `--purpose`（`acceptance` / `ai-self-test`）。

**DoD**：授权清单存在且场景与代理参数一致；模型配置已指向代理并记录原值；本树服务可用、代理端口空闲。

**异常回流**：授权未获批准或字段缺失 → 停止，向开发者补齐；端口被占用或服务未就绪 → 按 `run` 技能排查，不擅自改端口。