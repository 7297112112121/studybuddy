/**
 * 练习域错误码锁定用例:三域码字面与 HTTP 状态映射逐字取自 error.ts——
 * 改动即契约变更,须同步本测试与 app/api/contract.ts 的 ERROR_STATUS 并段。
 */
import { describe, expect, it } from "vitest";

import {
  PRACTICE_ALREADY_JUDGED,
  PRACTICE_CHAPTER_EMPTY,
  PRACTICE_ERROR_STATUS,
  PRACTICE_ROUND_COMPLETED,
} from "@/feature/practice/error";

describe("practice 域错误码", () => {
  it("三域码字面锁定", () => {
    expect(PRACTICE_ALREADY_JUDGED).toBe("PRACTICE_ALREADY_JUDGED");
    expect(PRACTICE_ROUND_COMPLETED).toBe("PRACTICE_ROUND_COMPLETED");
    expect(PRACTICE_CHAPTER_EMPTY).toBe("PRACTICE_CHAPTER_EMPTY");
  });

  it("域码 → HTTP 状态映射:判定冲突与轮次终结 409,空章 404", () => {
    expect(PRACTICE_ERROR_STATUS[PRACTICE_ALREADY_JUDGED]).toBe(409);
    expect(PRACTICE_ERROR_STATUS[PRACTICE_ROUND_COMPLETED]).toBe(409);
    expect(PRACTICE_ERROR_STATUS[PRACTICE_CHAPTER_EMPTY]).toBe(404);
    expect(Object.keys(PRACTICE_ERROR_STATUS)).toHaveLength(3);
  });
});
