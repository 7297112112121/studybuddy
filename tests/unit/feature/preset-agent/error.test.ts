/**
 * 预定义域错误码锁定用例:码字面与 HTTP 状态映射逐字取自 error.ts——
 * 改动即契约变更,须同步本测试与 app/api/contract.ts 的 ERROR_STATUS 并段。
 */
import { describe, expect, it } from "vitest";

import {
  PRESET_ERROR,
  PRESET_ERROR_STATUS,
} from "@/feature/preset-agent/error";

describe("preset 域错误码", () => {
  it("三域码字面锁定(AXY-65 退役 PRESET_IMMUTABLE)", () => {
    expect(PRESET_ERROR.PRESET_MISSING).toBe("PRESET_MISSING");
    expect(PRESET_ERROR.PRESET_ALREADY_ADDED).toBe("PRESET_ALREADY_ADDED");
    expect(PRESET_ERROR.PRESET_NOT_INSTANCE).toBe("PRESET_NOT_INSTANCE");
  });

  it("域码 → HTTP 状态映射:缺失 404,防重与换绑目标冲突 409", () => {
    expect(PRESET_ERROR_STATUS[PRESET_ERROR.PRESET_MISSING]).toBe(404);
    expect(PRESET_ERROR_STATUS[PRESET_ERROR.PRESET_ALREADY_ADDED]).toBe(409);
    expect(PRESET_ERROR_STATUS[PRESET_ERROR.PRESET_NOT_INSTANCE]).toBe(409);
    expect(Object.keys(PRESET_ERROR_STATUS)).toHaveLength(3);
  });
});
