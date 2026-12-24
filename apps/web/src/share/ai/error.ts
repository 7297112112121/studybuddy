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
  // 待作答 AskUser 提问不存在/不属于当前用户会话或回复(AXY-67)
  ASK_USER_NOT_FOUND: "AI_ASK_USER_NOT_FOUND",
  // AskUser 提问当前状态不允许该动作(非挂起态作答/非待稍后作答)
  ASK_USER_NOT_PENDING: "AI_ASK_USER_NOT_PENDING",
  // AskUser 答案未通过逐题校验
  ASK_USER_INVALID: "AI_ASK_USER_INVALID",
  // 挂起回合中断失败或等待落定超时
  ASK_USER_INTERRUPT_FAILED: "AI_ASK_USER_INTERRUPT_FAILED",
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
  [AI_ERROR.ASK_USER_NOT_FOUND]: 404,
  [AI_ERROR.ASK_USER_NOT_PENDING]: 409,
  [AI_ERROR.ASK_USER_INVALID]: 400,
  [AI_ERROR.ASK_USER_INTERRUPT_FAILED]: 503,
};
