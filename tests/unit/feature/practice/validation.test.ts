/**
 * 练习域校验单一真源直验(src/feature/practice/validation):
 * schema 取值域/界限/错误文案键与 wire 契约组合的直验用例,
 * 上限沿用题库同源常量(BANK_SUBJECT_MAX/BANK_CHAPTER_MAX)。
 */
import { describe, expect, it } from "vitest";

import { BANK_CHAPTER_MAX, BANK_SUBJECT_MAX } from "@/feature/bank/validation";
import {
  PRACTICE_GRADE_COMMENT_MAX,
  PRACTICE_GRADING_RESULTS,
  PRACTICE_JUDGE_RESULTS,
  PRACTICE_QUESTION_ID_MAX,
  PRACTICE_ROUND_STATUSES,
  PRACTICE_SUBJECTIVE_ANSWER_MAX,
  PRACTICE_USER_ANSWER_MAX,
  practiceAnswerInputSchema,
  practiceAnswerResultSchema,
  practiceAnsweredItemSchema,
  practiceGradeInputSchema,
  practiceGradeResultSchema,
  practiceProgressOrNullViewSchema,
  practiceProgressViewSchema,
  practiceScopeSchema,
  practiceSkipInputSchema,
  practiceStartInputSchema,
} from "@/feature/practice/validation";

describe("practice 取值域常量", () => {
  it("轮状态/判定结果取值域与界限常量逐字锁定", () => {
    expect(PRACTICE_ROUND_STATUSES).toEqual(["in_progress", "completed"]);
    expect(PRACTICE_JUDGE_RESULTS).toEqual(["correct", "wrong"]);
    expect(PRACTICE_QUESTION_ID_MAX).toBe(64);
    expect(PRACTICE_USER_ANSWER_MAX).toBe(500);
    expect(PRACTICE_GRADING_RESULTS).toEqual(["correct", "partial", "wrong"]);
    expect(PRACTICE_SUBJECTIVE_ANSWER_MAX).toBe(1000);
    expect(PRACTICE_GRADE_COMMENT_MAX).toBe(500);
  });
});

describe("practiceScopeSchema 合法值透传", () => {
  it("合法范围解析结果逐字段透传", () => {
    const parsed = practiceScopeSchema.parse({
      subject: "计算机网络",
      chapter: "第三章",
    });
    expect(parsed).toEqual({ subject: "计算机网络", chapter: "第三章" });
  });

  it("单字合法值与上限边界值 → 通过(界限内不拒)", () => {
    expect(
      practiceScopeSchema.safeParse({ subject: "数", chapter: "三" }).success,
    ).toBe(true);
    expect(
      practiceScopeSchema.safeParse({
        subject: "S".repeat(BANK_SUBJECT_MAX),
        chapter: "C".repeat(BANK_CHAPTER_MAX),
      }).success,
    ).toBe(true);
  });

  it("practiceStartInputSchema 与范围入参同源:空章节 → chapterRequired", () => {
    const parsed = practiceStartInputSchema.safeParse({
      subject: "计算机网络",
      chapter: "",
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe("bank.error.chapterRequired");
  });

  it("practiceAnsweredItemSchema:合法条目透传,缺 questionId → 拒绝", () => {
    expect(
      practiceAnsweredItemSchema.safeParse({
        questionId: "q1",
        result: "correct",
      }).success,
    ).toBe(true);
    expect(
      practiceAnsweredItemSchema.safeParse({ result: "correct" }).success,
    ).toBe(false);
  });
});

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
    expect(parsed.error?.issues[0]?.message).toBe("bank.error.subjectRequired");
  });

  it("科目超题库同源上限 → bank.error.subjectTooLong", () => {
    const parsed = practiceScopeSchema.safeParse({
      subject: "S".repeat(BANK_SUBJECT_MAX + 1),
      chapter: "第三章",
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe("bank.error.subjectTooLong");
  });

  it("章节为空 → bank.error.chapterRequired", () => {
    const parsed = practiceScopeSchema.safeParse({
      subject: "计算机网络",
      chapter: "",
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe("bank.error.chapterRequired");
  });

  it("章节超题库同源上限 → bank.error.chapterTooLong", () => {
    const parsed = practiceScopeSchema.safeParse({
      subject: "计算机网络",
      chapter: "C".repeat(BANK_CHAPTER_MAX + 1),
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe("bank.error.chapterTooLong");
  });

  it("非字符串入参 → 同键类型错误文案(subject/chapter)", () => {
    const badSubject = practiceScopeSchema.safeParse({
      subject: 123,
      chapter: "第三章",
    });
    expect(badSubject.error?.issues[0]?.message).toBe(
      "bank.error.subjectRequired",
    );
    const badChapter = practiceScopeSchema.safeParse({
      subject: "计算机网络",
      chapter: null,
    });
    expect(badChapter.error?.issues[0]?.message).toBe(
      "bank.error.chapterRequired",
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

  it("非字符串入参 → 同键类型错误文案(questionId/userAnswer)", () => {
    const badId = practiceAnswerInputSchema.safeParse({
      ...base,
      questionId: 42,
      userAnswer: "A",
    });
    expect(badId.error?.issues[0]?.message).toBe(
      "practice.error.questionIdRequired",
    );
    const badAnswer = practiceAnswerInputSchema.safeParse({
      ...base,
      questionId: "q1",
      userAnswer: ["甲"],
    });
    expect(badAnswer.error?.issues[0]?.message).toBe(
      "practice.error.userAnswerRequired",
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

  it("questionId 非字符串 → practice.error.questionIdRequired", () => {
    const parsed = practiceSkipInputSchema.safeParse({
      subject: "计算机网络",
      chapter: "第三章",
      questionId: 7,
    });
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

  it("判定结果取值域外 → 拒绝(三值扩域后,主观 partial 为合法值)", () => {
    const parsed = practiceProgressViewSchema.safeParse({
      status: "in_progress",
      answered: [{ questionId: "q1", result: "skipped" }],
      skipped: [],
    });
    expect(parsed.success).toBe(false);
  });
});

describe("practiceProgressOrNullViewSchema(进度可空视图)", () => {
  it("null 载荷(未开始态)→ 通过", () => {
    expect(practiceProgressOrNullViewSchema.safeParse(null).success).toBe(true);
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

  it("轮状态取值域外 → 拒绝", () => {
    const parsed = practiceAnswerResultSchema.safeParse({
      questionId: "q1",
      result: "correct",
      correctAnswer: "甲",
      status: "paused",
    });
    expect(parsed.success).toBe(false);
  });
});

describe("practiceGradeInputSchema(批改提交入参,C-8)", () => {
  it("合法批改提交(范围+题目+作答)→ 通过", () => {
    const parsed = practiceGradeInputSchema.safeParse({
      subject: "计算机网络",
      chapter: "第三章",
      questionId: "q1",
      answer: "OSI 共七层。",
    });
    expect(parsed.success).toBe(true);
  });

  it("空作答 → 拒绝 practice.error.userAnswerRequired", () => {
    const parsed = practiceGradeInputSchema.safeParse({
      subject: "计算机网络",
      chapter: "第三章",
      questionId: "q1",
      answer: "",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]!.message).toBe(
        "practice.error.userAnswerRequired",
      );
    }
  });

  it(`作答超过 ${PRACTICE_SUBJECTIVE_ANSWER_MAX} 字 → 拒绝`, () => {
    const parsed = practiceGradeInputSchema.safeParse({
      subject: "计算机网络",
      chapter: "第三章",
      questionId: "q1",
      answer: "长".repeat(PRACTICE_SUBJECTIVE_ANSWER_MAX + 1),
    });
    expect(parsed.success).toBe(false);
  });
});

describe("practiceGradeResultSchema(批改回执契约)", () => {
  it("三值判定回执(含逐点点评)→ 通过", () => {
    const parsed = practiceGradeResultSchema.safeParse({
      questionId: "q1",
      result: "partial",
      points: [
        { answered: true, pointText: "要点A", comment: "已答上。" },
        { answered: false, pointText: "要点B", comment: "未答上。" },
      ],
      status: "in_progress",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.result).toBe("partial");
      expect(parsed.data.points).toHaveLength(2);
    }
  });

  it("判定值取值域外(如 skipped)→ 拒绝", () => {
    const parsed = practiceGradeResultSchema.safeParse({
      questionId: "q1",
      result: "skipped",
      points: [],
      status: "in_progress",
    });
    expect(parsed.success).toBe(false);
  });
});

describe("practiceAnsweredItemSchema(进度条目,主观扩展向后兼容)", () => {
  it("客观条目(对/错,无 points)→ 通过(旧数据兼容)", () => {
    const parsed = practiceAnsweredItemSchema.safeParse({
      questionId: "q1",
      result: "correct",
    });
    expect(parsed.success).toBe(true);
  });

  it("主观条目(三值+逐点点评)→ 通过(AC-3 回显)", () => {
    const parsed = practiceAnsweredItemSchema.safeParse({
      questionId: "q2",
      result: "partial",
      points: [{ answered: false, pointText: "要点B", comment: "未答上。" }],
    });
    expect(parsed.success).toBe(true);
  });
});
