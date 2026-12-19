# BUGFIX:AI 写工具停在 asking 与写回执/事件桥/时区缺陷

- 编号:FIX-4;日期:2026-12-20;路线:bug_fix 裁决(大半径,开发者已批准)

## 现象

对话让「日常生活学习伙伴」新增日程无回复无落库;tool_call 停在 `state="asking"`。权限修复后依次暴露:写工具回执 `error: "'data'"`、计划/课堂变更无会话事件、「明天」按 UTC 算成前一天。

## 复现

- 主库数据复制的分支库(海渝会话)发「我明天得学java输入输出，帮我加下日程」:流只回 `start` 帧,消息 `create_calendar_entry_tool` 为 asking,`calendar_entry` 0 行;
- 运行态提示 `<current-time>2026-12-19T16:30:23</current-time><timezone>UTC</timezone>`;
- 主库 `tool` 表缺 `calendar_query` 行(17/18),该 agent 未绑定该工具;
- 权限修复后更新日程库已写入但回执 `error: "'data'"`;创建计划成功但流无 `data-plan-changed`。

## 根因

1. 15 个内部写工具 `FunctionTool` 未声明 permission,框架默认 ASK;交互会话 DEFAULT 权限模式产出 `RequireUserConfirmEvent`,Next 侧事件消费面未收录且无确认 UI,调用永久停在 asking。
2. Next 侧 void 写端点响应 `{"ok":true}` 无 `data` 键,agent 适配器统一取 `payload["data"]` 抛 `KeyError`;受影响 calendar update/delete、plan collect/rename/remove/delete、classroom save。
3. `app.py` 的 `_domain_event_middlewares` 未挂计划/课堂事件桥,变更与删除确认卡片事件不上会话流。
4. 框架 `InjectionConfig` 默认时区 UTC 且 `create_app` 未注入,模型按 UTC 日期算「明天」。
5. `calendar_query` 主库漂移缺失,存量 agent 绑定非整组。

## 修复

- 写工具显式 `PermissionDecision(ALLOW)`(日历 3、计划 6、课堂 5、出题 1);查询工具原有 ALLOW 不变;删除两段式确认逻辑不变。
- `next_client.ensure_ok` 校验无载荷成功臂/失败臂,7 个 void 写适配器改用并返回 `None`。
- `_domain_event_middlewares` 补挂 `PlanEventBridgeMiddleware`、`ClassroomEventBridgeMiddleware`。
- 新增 `agent_runtime.StudyBuddyAgent`,`AGENT_TIMEZONE` 缺省 `Asia/Shanghai` 注入 `InjectionConfig`;`app.py` 传 `custom_agent_cls`;`.env.example` 增配置。
- 新迁移 `20261219163741_repair_calendar_query_seed`:幂等补插 `calendar_query` 行,并为已绑日历组其他成员的 agent 补绑整组。

## 回归验证

- agent-service 定向 pytest 91 passed(新增权限/时区/适配器/事件桥接线测试);迁移定向 endpoint 测试 2 passed。
- 分支全栈实测(海渝,`/api/chat` 真链路):新建日程落库 2026-12-21 且流回 `data-calendar-changed`;查询 12-21 周并改至 08:30–10:30 成功;创建计划、计划内新建日程、重命名、移出、删除两段式(确认卡片 → 确认标记 → 删除且成员日程保留)全通;日程删除两段式全通;运行态时区为 Asia/Shanghai。