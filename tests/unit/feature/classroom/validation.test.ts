/**
 * 课堂草稿 wire 契约单测:语言档位四档逐一接受/未知拒收、64KB 边界、
 * 空内容允许、读端点复验可空载荷。纯函数零桩直测(单元测试纪律)。
 */
import { describe, expect, it } from "vitest";

import {
  CLASSROOM_CONTENT_MAX,
  CLASSROOM_LANGUAGES,
  CLASSROOM_NAME_MAX,
  classroomCodeListItemSchema,
  classroomCodeListViewSchema,
  classroomCodeNameSchema,
  classroomCodeViewSchema,
  createClassroomCodeInputSchema,
  lastOpenedCodeInputSchema,
  saveClassroomCodeInputSchema,
} from "@/feature/classroom/validation";

describe("课堂代码名称契约", () => {
  it("接受常规名称且输出为去首尾空白后的入库形态", () => {
    const parsed = classroomCodeNameSchema.safeParse("  两数之和  ");
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data).toBe("两数之和");
  });

  it("接受恰为 50 字符的名称(上限边界)", () => {
    expect(
      classroomCodeNameSchema.safeParse("a".repeat(CLASSROOM_NAME_MAX)).success,
    ).toBe(true);
  });

  it("拒绝 trim 后空串名称,文案键为 nameRequired(空格不算名称)", () => {
    const parsed = classroomCodeNameSchema.safeParse("   ");
    expect(parsed.success).toBe(false);
    expect(parsed.success === false && parsed.error.issues[0].message).toBe(
      "classroom.error.nameRequired",
    );
  });

  it("拒绝超 50 字符名称,文案键为 nameTooLong", () => {
    const parsed = classroomCodeNameSchema.safeParse(
      "a".repeat(CLASSROOM_NAME_MAX + 1),
    );
    expect(parsed.success).toBe(false);
    expect(parsed.success === false && parsed.error.issues[0].message).toBe(
      "classroom.error.nameTooLong",
    );
  });
});

describe("课堂代码新建入参契约", () => {
  it("接受含合法名称的入参", () => {
    expect(
      createClassroomCodeInputSchema.safeParse({ name: "排序练习" }).success,
    ).toBe(true);
  });

  it("拒绝缺名称的入参", () => {
    expect(createClassroomCodeInputSchema.safeParse({}).success).toBe(false);
  });
});

describe("课堂代码列表视图契约", () => {
  it("接受空列表与空指针(空态判定锚名下无任何代码)", () => {
    const view = { items: [], lastOpenedCodeId: null };
    expect(classroomCodeListViewSchema.safeParse(view).success).toBe(true);
  });

  it("接受含列表项与指针的完整视图", () => {
    const view = {
      items: [
        {
          id: "c1",
          name: "排序练习",
          language: "python",
          updatedAt: "2026-12-13T00:00:00.000Z",
        },
      ],
      lastOpenedCodeId: "c1",
    };
    expect(classroomCodeListItemSchema.safeParse(view.items[0]).success).toBe(
      true,
    );
    expect(classroomCodeListViewSchema.safeParse(view).success).toBe(true);
  });

  it("拒绝缺 lastOpenedCodeId 的视图(指针字段必在,空值即 null)", () => {
    const view = { items: [] };
    expect(classroomCodeListViewSchema.safeParse(view).success).toBe(false);
  });
});

describe("课堂代码按份视图契约", () => {
  it("接受完整视图:content 可空即空内容", () => {
    const view = {
      id: "c1",
      name: "排序练习",
      content: null,
      language: "cpp",
      updatedAt: "2026-12-13T00:00:00.000Z",
    };
    expect(classroomCodeViewSchema.safeParse(view).success).toBe(true);
  });

  it("拒绝缺 name 的视图", () => {
    const view = {
      id: "c1",
      content: "x",
      language: "python",
      updatedAt: "2026-12-13T00:00:00.000Z",
    };
    expect(classroomCodeViewSchema.safeParse(view).success).toBe(false);
  });
});

describe("课堂代码按份保存入参契约", () => {
  it.each(CLASSROOM_LANGUAGES)("接受语言档位 %s 的按份保存入参", (language) => {
    const parsed = saveClassroomCodeInputSchema.safeParse({
      content: "print(1)",
      language,
    });
    expect(parsed.success).toBe(true);
  });

  it("内容恰为 64KB 上限接受,超一字节拒收", () => {
    const boundary = "a".repeat(CLASSROOM_CONTENT_MAX);
    expect(
      saveClassroomCodeInputSchema.safeParse({
        content: boundary,
        language: "python",
      }).success,
    ).toBe(true);
    expect(
      saveClassroomCodeInputSchema.safeParse({
        content: `${boundary}a`,
        language: "python",
      }).success,
    ).toBe(false);
  });

  it("接受空内容(空内容不是空态)", () => {
    expect(
      saveClassroomCodeInputSchema.safeParse({
        content: "",
        language: "java",
      }).success,
    ).toBe(true);
  });
});

describe("上次打开指针入参契约", () => {
  it("接受指向具体代码的指针", () => {
    expect(lastOpenedCodeInputSchema.safeParse({ codeId: "c1" }).success).toBe(
      true,
    );
  });

  it("接受空指针(清除语义)", () => {
    expect(lastOpenedCodeInputSchema.safeParse({ codeId: null }).success).toBe(
      true,
    );
  });

  it("拒绝缺 codeId 字段的入参", () => {
    expect(lastOpenedCodeInputSchema.safeParse({}).success).toBe(false);
  });
});
