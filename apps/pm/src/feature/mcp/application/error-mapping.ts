/**
 * MCP 错误归一(R-02):ApiError 契约码 → 工具级明确文案,禁裸堆栈。
 * 未知异常兜底统一文案(兜底码归切面,与异常处理纪律一致)。
 */
import { ApiError, API_ERROR } from "@/config/error";

/** 契约码 → 用户可感知提示(缺省给兜底文案) */
const ERROR_TEXT: Record<string, string> = {
  [API_ERROR.NOT_FOUND]: "目标内容不存在或已删除",
  [API_ERROR.INVALID_INPUT]: "参数不合法,请检查输入",
  [API_ERROR.UNAUTHORIZED]: "凭证缺失或失效,请重新配置 token",
  [API_ERROR.FORBIDDEN]: "无权执行该操作",
  [API_ERROR.SAVE_FAILED]: "保存失败,请重试",
  [API_ERROR.LOAD_FAILED]: "读取失败,请重试",
};

const FALLBACK_TEXT = "操作失败,请稍后重试或联系开发者";

/** 归一为工具错误产出(isError+文案,无堆栈):契约码映射,未知异常兜底 */
export function toToolErrorOutcome(error: unknown): {
  text: string;
  structured: Record<string, unknown>;
} {
  if (error instanceof ApiError) {
    return {
      text: ERROR_TEXT[error.code] ?? FALLBACK_TEXT,
      structured: { ok: false, error: error.code },
    };
  }
  return { text: FALLBACK_TEXT, structured: { ok: false, error: "INTERNAL" } };
}

export { ERROR_TEXT, FALLBACK_TEXT };
