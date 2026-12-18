/**
 * 预定义域契约码:添加防重、清单缺失与换绑目标的业务状态语义。
 * 技术报错不在此登记,仍由统一接口契约切面归一兜底码(与 share/ai/error.ts 同形)。
 */
export const PRESET_ERROR = {
  // 预定义标识在定义文件中不存在(文件更新/拼错,清单一过性)
  PRESET_MISSING: "PRESET_MISSING",
  // 同一管理员对同一预定义已有在册实例(BR-02,唯一约束原子判定)
  PRESET_ALREADY_ADDED: "PRESET_ALREADY_ADDED",
  // 换绑目标不是预定义实例(普通实例走既有 PATCH 端点)
  PRESET_NOT_INSTANCE: "PRESET_NOT_INSTANCE",
  // 预定义实例不可修改:整表单 PATCH 命中预定义实例即拒绝
  // (BR-03 双保险,白名单唯一通道是 model-binding 端点)
  PRESET_IMMUTABLE: "PRESET_IMMUTABLE",
} as const;

export type PresetErrorCode = (typeof PRESET_ERROR)[keyof typeof PRESET_ERROR];

/** 预定义域错误码 → HTTP 状态(仅传输语义);与码表同处登记。 */
export const PRESET_ERROR_STATUS: Record<PresetErrorCode, number> = {
  [PRESET_ERROR.PRESET_MISSING]: 404,
  [PRESET_ERROR.PRESET_ALREADY_ADDED]: 409,
  [PRESET_ERROR.PRESET_NOT_INSTANCE]: 409,
  [PRESET_ERROR.PRESET_IMMUTABLE]: 409,
};
