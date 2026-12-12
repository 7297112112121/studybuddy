# chat 业务规则

AI 会话进入本域开发前必读;全局纪律见根 AGENTS.md。

- 端点与 wire 契约:单一真源为 `src/feature/chat/validation.ts`;端点清单(读/建走 `src/feature/chat/requests.ts`,消息流不走该文件):
  - GET `/api/chat/agents` —— 列当前用户可见 agent,载荷 `chatAgentViewsSchema` 复验
  - GET `/api/chat/sessions?agentId={id}` —— 列指定 agent 会话摘要(`chatSessionViewsSchema`;name 可空、含 isRunning/updatedAt)
  - POST `/api/chat/sessions` —— 创建会话,入参 `{agentId}`,模型配置由服务端默认装配;回执 `{id}`
  - GET `/api/chat/messages?agentId&sessionId` —— 会话历史最新一页,limit 经 coerce 缺省 10(`CHAT_HISTORY_DEFAULT`)、硬界 200(`CHAT_HISTORY_MAX`)
  - POST `/api/chat` —— AI 触发端点(单请求流,`src/app/api/chat/route.ts`),经 AI SDK transport 直达,不经 requests.ts;入参 `chatTriggerSchema`,文本从末条 user 消息 text 部件派生,≥1 且 ≤2000 字(`CHAT_TEXT_MAX=2000`,后端兜底)
  - 界限要点:消息视图 role 枚举 user|assistant,parts 仅 type:"text";createdAt 可选(老载荷容缺,AXY-30 补投核对锚)
- 数据表:本域无独立表(无 infrastructure;ADR-0034:AI 数据一律经 Next 内网 API 落 Next 业务逻辑层入库)
- 错误码:无独立错误码文件;校验错误为 i18n messageKey(chat.error.textRequired / chat.error.textTooLong);公共错误码同 `src/config/error.ts`
- 本域特有纪律与技术债:
  - ADR-0030 SSE 全链(Agent Service 会话流 → Next Route Handler 加工 → 前端打字机;不引 WebSocket/gRPC;用户输入走普通 POST 不经流通道)
  - ADR-0031 AI SDK(useChat + message parts 生成式 UI,transport 指向自有 Route Handler;代码以随包文档/源码为真源禁止凭记忆书写;不引第二套聊天组件库)
  - ADR-0034 AI 持久化边界(python 服务无持久层)
  - ADR-0039 聊天 markdown 渲染唯一经 react-markdown(不启用 rehype-raw;仅 assistant 气泡;GFM 暂缓另评审)
  - store 纪律(`presentation/store.ts`):loadSeq 单调序号竞态守卫,过期响应整体丢弃;选定 agent 默认取 createdAt 最新;无会话自动创建;消息流状态归 useChat 托管不入 store
- 未决项:触发端点 Msg 发送者名试点固定为 "user",个性化署名归后续轮
- 页面路由:无专有 chat 页面条目;ChatRail 挂载于全局应用壳 `src/app/(app)/_shell/AiRail.tsx`
