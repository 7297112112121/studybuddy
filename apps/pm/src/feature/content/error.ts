/** 内容域错误码(PM):BR-01 并发冲突、BR-03 导出落盘失败、ITEM-7 重命名路径占用。 */
export const CONTENT_ERROR = {
  /** 保存携带的版本戳与服务端当前不一致(BR-01),客户端提示覆盖/放弃 */
  CONCURRENT_CONFLICT: "CONCURRENT_CONFLICT",
  /** 重命名目标路径已被包内既有文件占用(ITEM-7 BR-01),拒绝且不覆盖 */
  PATH_CONFLICT: "PATH_CONFLICT",
  /** 导出写服务器导出区失败(BR-03),旧快照保留不覆盖 */
  EXPORT_WRITE_FAILED: "EXPORT_WRITE_FAILED",
} as const;

export type ContentErrorCode = keyof typeof CONTENT_ERROR;

export const CONTENT_ERROR_STATUS: Record<ContentErrorCode, number> = {
  [CONTENT_ERROR.CONCURRENT_CONFLICT]: 409,
  [CONTENT_ERROR.PATH_CONFLICT]: 409,
  [CONTENT_ERROR.EXPORT_WRITE_FAILED]: 500,
};

/** PG 协议错误码:唯一约束冲突(判定处引用常量,禁裸字面量)。 */
export const PG_UNIQUE_VIOLATION = "23505";
