/**
 * 发布域契约码:绑定目标的业务状态语义。
 * 技术报错不在此登记,仍由统一接口契约切面归一兜底码(与 preset-agent/error.ts 同形)。
 */
export const AGENT_PUBLISH_ERROR = {
  // 绑定目标不是全平台已发布 agent(未发布/已删/不存在,BR-01 入口拒绝)
  GRADING_BINDING_TARGET_INVALID: "GRADING_BINDING_TARGET_INVALID",
} as const;

export type AgentPublishErrorCode =
  (typeof AGENT_PUBLISH_ERROR)[keyof typeof AGENT_PUBLISH_ERROR];

/** 发布域错误码 → HTTP 状态(仅传输语义);与码表同处登记。 */
export const AGENT_PUBLISH_ERROR_STATUS: Record<AgentPublishErrorCode, number> =
  {
    [AGENT_PUBLISH_ERROR.GRADING_BINDING_TARGET_INVALID]: 409,
  };
