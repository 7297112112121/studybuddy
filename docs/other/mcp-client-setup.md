# MCP 接入指引(AI 通道)

PM 应用经 MCP 官方 SDK 暴露 streamable HTTP 端点,工具面覆盖条目(增删改查+导出)与编号(类型 CRUD+取号+基线+占用+软删)共 11 个工具。

## 端点与认证

- URL:`http://localhost:4510/api/mcp`(经 SSH 端口转发访问服务器,见部署 runbook)
- 认证:`Authorization: Bearer <CLI token>`(与 CLI 同源,后台界面「CLI 接入」区签发)

## 客户端配置

Claude Code:

```bash
claude mcp add --transport http studybuddy-pm http://localhost:4510/api/mcp \
  --header "Authorization: Bearer <CLI token>"
```

其他 MCP 客户端:transport 选 streamable HTTP,header 同上。

## 前置

1. 服务器 pm 栈已部署(`deploy.sh <sha> pm`)
2. 本地 SSH 端口转发:`ssh -N -L 4510:127.0.0.1:4510 studybuddy-dev`
3. 后台界面登录 admin,生成 CLI token
