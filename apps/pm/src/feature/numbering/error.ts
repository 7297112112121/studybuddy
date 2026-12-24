/** 编号域错误码(PM ITEM-2):业务冲突一律 409,提示语义由客户端折算。 */
export const NUMBERING_ERROR = {
  /** 类型前缀已存在(含软删类型,BR-03/D-07 禁复用) */
  TYPE_KEY_TAKEN: "TYPE_KEY_TAKEN",
  /** 基线新值小于当前值(BR-06 只增不减) */
  BASELINE_SHRINK: "BASELINE_SHRINK",
  /** 取号撞号:行锁串行化下仍触唯一约束(理论兜底,BR-02/BR-01) */
  ISSUE_CONFLICT: "ISSUE_CONFLICT",
} as const;

export type NumberingErrorCode = keyof typeof NUMBERING_ERROR;

export const NUMBERING_ERROR_STATUS: Record<NumberingErrorCode, number> = {
  [NUMBERING_ERROR.TYPE_KEY_TAKEN]: 409,
  [NUMBERING_ERROR.BASELINE_SHRINK]: 409,
  [NUMBERING_ERROR.ISSUE_CONFLICT]: 409,
};
