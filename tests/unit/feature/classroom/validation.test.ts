/**
 * 课堂草稿 wire 契约单测:语言档位四档逐一接受/未知拒收、64KB 边界、
 * 空内容允许、读端点复验可空载荷。纯函数零桩直测(单元测试纪律)。
 */
import { describe, expect, it } from "vitest";

import {
  CLASSROOM_CONTENT_MAX,
  CLASSROOM_LANGUAGES,
  classroomDraftInputSchema,
  classroomDraftViewNullableSchema,
} from "@/feature/classroom/validation";

describe("课堂草稿写端点入参契约", () => {
  it.each(CLASSROOM_LANGUAGES)("接受语言档位 %s", (language) => {
    const parsed = classroomDraftInputSchema.safeParse({
      content: "print(1)",
      language,
    });
    expect(parsed.success).toBe(true);
  });

  it("拒绝未知语言档位 ruby(BR-02)", () => {
    const parsed = classroomDraftInputSchema.safeParse({
      content: "",
      language: "ruby",
    });
    expect(parsed.success).toBe(false);
  });

  it("内容恰为 64KB 上限接受,超一字节拒收(BR-05)", () => {
    const boundary = "a".repeat(CLASSROOM_CONTENT_MAX);
    const atLimit = classroomDraftInputSchema.safeParse({
      content: boundary,
      language: "python",
    });
    const overLimit = classroomDraftInputSchema.safeParse({
      content: `${boundary}a`,
      language: "python",
    });
    expect(atLimit.success).toBe(true);
    expect(overLimit.success).toBe(false);
  });

  it("接受空内容(BR-04 允许性规则)", () => {
    const parsed = classroomDraftInputSchema.safeParse({
      content: "",
      language: "cpp",
    });
    expect(parsed.success).toBe(true);
  });
});

describe("课堂草稿读端点复验契约", () => {
  it("接受 null 载荷(空态=记录不存在)", () => {
    expect(classroomDraftViewNullableSchema.safeParse(null).success).toBe(true);
  });

  it("接受完整视图(updatedAt 为 ISO 字符串 wire 形态)", () => {
    const view = {
      content: "print(1)",
      language: "java",
      updatedAt: "2026-12-13T00:00:00.000Z",
    };
    expect(classroomDraftViewNullableSchema.safeParse(view).success).toBe(true);
  });

  it("拒绝缺 updatedAt 的载荷", () => {
    const view = { content: "x", language: "javascript" };
    expect(classroomDraftViewNullableSchema.safeParse(view).success).toBe(
      false,
    );
  });

  it("拒绝未知语言档位", () => {
    const view = {
      content: "x",
      language: "ruby",
      updatedAt: "2026-12-13T00:00:00.000Z",
    };
    expect(classroomDraftViewNullableSchema.safeParse(view).success).toBe(
      false,
    );
  });

  it("拒绝超上限内容的视图", () => {
    const view = {
      content: "a".repeat(CLASSROOM_CONTENT_MAX + 1),
      language: "python",
      updatedAt: "2026-12-13T00:00:00.000Z",
    };
    expect(classroomDraftViewNullableSchema.safeParse(view).success).toBe(
      false,
    );
  });
});
