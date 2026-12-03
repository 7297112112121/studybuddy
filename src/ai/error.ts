/**
 * AI 域契约码:agent-service 面向用户的业务缺失语义(agent/会话未就绪)。
 * 技术报错不在此登记,仍由统一接口契约切面按方向归一兜底码。
 */
export const AI_ERROR = {
  AGENT_MISSING: "AI_AGENT_MISSING",
  SESSION_MISSING: "AI_SESSION_MISSING",
} as const;

export type AiErrorCode = (typeof AI_ERROR)[keyof typeof AI_ERROR];

/** AI 域错误码 → HTTP 状态(仅传输语义);与码表同处登记。 */
export const AI_ERROR_STATUS: Record<AiErrorCode, number> = {
  [AI_ERROR.AGENT_MISSING]: 404,
  [AI_ERROR.SESSION_MISSING]: 404,
};
