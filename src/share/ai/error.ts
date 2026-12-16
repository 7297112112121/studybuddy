/**
 * AI 域契约码:agent-service 面向用户的业务缺失语义(agent/会话未就绪)
 * 与平台模型配置业务状态语义。技术报错不在此登记,仍由统一接口契约切面
 * 按方向归一兜底码。
 */
export const AI_ERROR = {
  AGENT_MISSING: "AI_AGENT_MISSING",
  SESSION_MISSING: "AI_SESSION_MISSING",
  // 删除被 agent 绑定的模型配置(业务裁决:阻止删除)
  MODEL_CONFIG_IN_USE: "AI_MODEL_CONFIG_IN_USE",
  // agent 绑定的模型配置缺失(管理端已强制必填,运行时为数据不一致防御臂)
  MODEL_MISSING: "AI_MODEL_MISSING",
  // agent 工具配置写入时引用的工具行缺失(事务内行锁校验防御臂)
  TOOL_MISSING: "AI_TOOL_MISSING",
  // agent 工具配置写入时引用的工具未启用(规则 1 门控,DB 层原子校验)
  TOOL_DISABLED: "AI_TOOL_DISABLED",
  // 禁用被 agent 绑定的工具未携带踢出确认(规则 2 确认弹窗服务端防线)
  TOOL_KICK_REQUIRED: "AI_TOOL_KICK_REQUIRED",
  // agent 工具配置写入时工具组成员只出现一部分(组级整体启停,整组
  // 出现或整组缺席,不可单勾——BR-5 入口校验防线)
  TOOL_GROUP_PARTIAL: "AI_TOOL_GROUP_PARTIAL",
  // AI 删除日程携带确认请求 id 但确认标记不存在或已过期(当轮有效,
  // 刷新后卡片呈失效态——BR-4 防线)
  CALENDAR_CONFIRM_MISSING: "AI_CALENDAR_CONFIRM_MISSING",
  // AI 删除日程携带确认请求 id 但该请求尚未经用户确认(未经确认不删除
  // ——BR-3 防线)
  CALENDAR_CONFIRM_REQUIRED: "AI_CALENDAR_CONFIRM_REQUIRED",
  // AI 删除计划携带确认请求 id 但确认标记不存在或已过期(当轮有效,
  // 刷新后卡片呈失效态——BR-6 防线,词汇对齐日历域)
  PLAN_CONFIRM_MISSING: "AI_PLAN_CONFIRM_MISSING",
  // AI 删除计划携带确认请求 id 但该请求尚未经用户确认(未经确认不删除
  // ——BR-5 防线)
  PLAN_CONFIRM_REQUIRED: "AI_PLAN_CONFIRM_REQUIRED",
  // AI 删除课堂代码携带确认请求 id 但确认标记不存在或已过期(当轮有效,
  // 刷新后卡片呈失效态——AXY-39 BR-6 防线,词汇对齐计划域)
  CLASSROOM_CONFIRM_MISSING: "AI_CLASSROOM_CONFIRM_MISSING",
  // AI 删除课堂代码携带确认请求 id 但该请求尚未经用户确认(未经确认不
  // 删除——AXY-39 BR-5 防线,词汇对齐计划域)
  CLASSROOM_CONFIRM_REQUIRED: "AI_CLASSROOM_CONFIRM_REQUIRED",
} as const;

export type AiErrorCode = (typeof AI_ERROR)[keyof typeof AI_ERROR];

/** AI 域错误码 → HTTP 状态(仅传输语义);与码表同处登记。 */
export const AI_ERROR_STATUS: Record<AiErrorCode, number> = {
  [AI_ERROR.AGENT_MISSING]: 404,
  [AI_ERROR.SESSION_MISSING]: 404,
  [AI_ERROR.MODEL_CONFIG_IN_USE]: 409,
  [AI_ERROR.MODEL_MISSING]: 404,
  [AI_ERROR.TOOL_MISSING]: 404,
  [AI_ERROR.TOOL_DISABLED]: 409,
  [AI_ERROR.TOOL_KICK_REQUIRED]: 409,
  [AI_ERROR.TOOL_GROUP_PARTIAL]: 409,
  [AI_ERROR.CALENDAR_CONFIRM_MISSING]: 404,
  [AI_ERROR.CALENDAR_CONFIRM_REQUIRED]: 409,
  [AI_ERROR.PLAN_CONFIRM_MISSING]: 404,
  [AI_ERROR.PLAN_CONFIRM_REQUIRED]: 409,
  [AI_ERROR.CLASSROOM_CONFIRM_MISSING]: 404,
  [AI_ERROR.CLASSROOM_CONFIRM_REQUIRED]: 409,
};
