/**
 * 投送域契约码:投送规则的缺失语义与调度通道异常语义。技术报错不在
 * 此登记,仍由统一接口契约切面按方向归一兜底码。
 */
export const DISPATCH_ERROR = {
  // 投送规则不存在(删除/启停未命中)
  RULE_MISSING: "DISPATCH_RULE_MISSING",
  // 目标 agent 缺失或未发布(投送生效前提,BR-2 配置面臂)
  AGENT_UNAVAILABLE: "DISPATCH_AGENT_UNAVAILABLE",
  // 框架调度通道不可达(注册/对账失败,E-1)
  SCHEDULE_UNAVAILABLE: "DISPATCH_SCHEDULE_UNAVAILABLE",
} as const;

export type DispatchErrorCode =
  (typeof DISPATCH_ERROR)[keyof typeof DISPATCH_ERROR];

/** 投送域错误码 → HTTP 状态(仅传输语义);与码表同处登记。 */
export const DISPATCH_ERROR_STATUS: Record<DispatchErrorCode, number> = {
  [DISPATCH_ERROR.RULE_MISSING]: 404,
  [DISPATCH_ERROR.AGENT_UNAVAILABLE]: 404,
  [DISPATCH_ERROR.SCHEDULE_UNAVAILABLE]: 503,
};
