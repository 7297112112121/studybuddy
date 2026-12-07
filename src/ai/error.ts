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
} as const;

export type AiErrorCode = (typeof AI_ERROR)[keyof typeof AI_ERROR];

/** AI 域错误码 → HTTP 状态(仅传输语义);与码表同处登记。 */
export const AI_ERROR_STATUS: Record<AiErrorCode, number> = {
  [AI_ERROR.AGENT_MISSING]: 404,
  [AI_ERROR.SESSION_MISSING]: 404,
  [AI_ERROR.MODEL_CONFIG_IN_USE]: 409,
  [AI_ERROR.MODEL_MISSING]: 404,
};
