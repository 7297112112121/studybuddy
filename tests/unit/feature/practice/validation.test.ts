/**
 * 练习域校验单一真源直验(src/feature/practice/validation):
 * schema 取值域/界限/错误文案键与 wire 契约组合的直验用例,
 * 上限沿用题库同源常量(BANK_SUBJECT_MAX/BANK_CHAPTER_MAX)。
 */
import { describe, expect, it } from "vitest";

import {
  BANK_CHAPTER_MAX,
  BANK_SUBJECT_MAX,
} from "@/feature/bank/validation";
import {
  PRACTICE_QUESTION_ID_MAX,
  PRACTICE_USER_ANSWER_MAX,
  practiceAnswerInputSchema,
  practiceAnswerResultSchema,
  practiceProgressOrNullViewSchema,
  practiceProgressViewSchema,
  practiceScopeSchema,
  practiceSkipInputSchema,
} from "@/feature/practice/validation";

describe("practiceScopeSchema(科目/章节范围入参)", () => {
  it("合法范围 → 通过", () => {
    const parsed = practiceScopeSchema.safeParse({
      subject: "计算机网络",
      chapter: "第三章",
    });
    expect(parsed.success).toBe(true);
  });

  it("科目为空 → bank.error.subjectRequired", () => {
    const parsed = practiceScopeSchema.safeParse({
      subject: "",
      chapter: "第三章",
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe(
      "bank.error.subjectRequired",
    );
  });

  it("科目超题库同源上限 → bank.error.subjectTooLong", () => {
    const parsed = practiceScopeSchema.safeParse({
      subject: "S".repeat(BANK_SUBJECT_MAX + 1),
      chapter: "第三章",
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe(
      "bank.error.subjectTooLong",
    );
  });

  it("章节为空 → bank.error.chapterRequired", () => {
    const parsed = practiceScopeSchema.safeParse({
      subject: "计算机网络",
      chapter: "",
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe(
      "bank.error.chapterRequired",
    );
  });

  it("章节超题库同源上限 → bank.error.chapterTooLong", () => {
    const parsed = practiceScopeSchema.safeParse({
      subject: "计算机网络",
      chapter: "C".repeat(BANK_CHAPTER_MAX + 1),
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe(
      "bank.error.chapterTooLong",
    );
  });
});

describe("practiceAnswerInputSchema(判定提交入参)", () => {
  const base = { subject: "计算机网络", chapter: "第三章" };

  it("合法入参 → 通过", () => {
    const parsed = practiceAnswerInputSchema.safeParse({
      ...base,
      questionId: "q1",
      userAnswer: "A",
    });
    expect(parsed.success).toBe(true);
  });

  it("userAnswer 为空 → practice.error.userAnswerRequired", () => {
    const parsed = practiceAnswerInputSchema.safeParse({
      ...base,
      questionId: "q1",
      userAnswer: "",
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe(
      "practice.error.userAnswerRequired",
    );
  });

  it("userAnswer 超上限 → practice.error.userAnswerTooLong", () => {
    const parsed = practiceAnswerInputSchema.safeParse({
      ...base,
      questionId: "q1",
      userAnswer: "A".repeat(PRACTICE_USER_ANSWER_MAX + 1),
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe(
      "practice.error.userAnswerTooLong",
    );
  });

  it("questionId 超技术默认上限 → practice.error.questionIdInvalid", () => {
    const parsed = practiceAnswerInputSchema.safeParse({
      ...base,
      questionId: "q".repeat(PRACTICE_QUESTION_ID_MAX + 1),
      userAnswer: "A",
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe(
      "practice.error.questionIdInvalid",
    );
  });
});

describe("practiceSkipInputSchema(跳题入参)", () => {
  it("合法入参 → 通过", () => {
    const parsed = practiceSkipInputSchema.safeParse({
      subject: "计算机网络",
      chapter: "第三章",
      questionId: "q1",
    });
    expect(parsed.success).toBe(true);
  });

  it("questionId 为空 → practice.error.questionIdRequired", () => {
    const parsed = practiceSkipInputSchema.safeParse({
      subject: "计算机网络",
      chapter: "第三章",
      questionId: "",
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe(
      "practice.error.questionIdRequired",
    );
  });
});

describe("practiceProgressViewSchema(进度视图契约)", () => {
  it("完整进度视图 → 通过", () => {
    const parsed = practiceProgressViewSchema.safeParse({
      status: "in_progress",
      answered: [{ questionId: "q1", result: "correct" }],
      skipped: ["q2"],
    });
    expect(parsed.success).toBe(true);
  });

  it("状态取值域外 → 拒绝", () => {
    const parsed = practiceProgressViewSchema.safeParse({
      status: "abandoned",
      answered: [],
      skipped: [],
    });
    expect(parsed.success).toBe(false);
  });

  it("判定结果取值域外 → 拒绝", () => {
    const parsed = practiceProgressViewSchema.safeParse({
      status: "in_progress",
      answered: [{ questionId: "q1", result: "partial" }],
      skipped: [],
    });
    expect(parsed.success).toBe(false);
  });
});

describe("practiceProgressOrNullViewSchema(进度可空视图)", () => {
  it("null 载荷(未开始态)→ 通过", () => {
    expect(
      practiceProgressOrNullViewSchema.safeParse(null).success,
    ).toBe(true);
  });

  it("进度视图载荷 → 通过", () => {
    const parsed = practiceProgressOrNullViewSchema.safeParse({
      status: "completed",
      answered: [],
      skipped: [],
    });
    expect(parsed.success).toBe(true);
  });

  it("非空非视图载荷 → 拒绝", () => {
    expect(
      practiceProgressOrNullViewSchema.safeParse({ status: "x" }).success,
    ).toBe(false);
  });
});

describe("practiceAnswerResultSchema(判定结果视图契约)", () => {
  it("完整判定结果 → 通过", () => {
    const parsed = practiceAnswerResultSchema.safeParse({
      questionId: "q1",
      result: "wrong",
      correctAnswer: "B",
      status: "in_progress",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.result).toBe("wrong");
    }
  });

  it("缺 correctAnswer → 拒绝", () => {
    const parsed = practiceAnswerResultSchema.safeParse({
      questionId: "q1",
      result: "correct",
      status: "completed",
    });
    expect(parsed.success).toBe(false);
  });
});
