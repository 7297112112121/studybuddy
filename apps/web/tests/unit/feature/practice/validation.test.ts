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
  PRACTICE_WRONG_PAGE_MAX,
  PRACTICE_WRONG_PAGE_SIZE,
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
  practiceWrongBookQuerySchema,
  practiceWrongBookViewSchema,
  practiceWrongRecordViewSchema,
  practiceWrongStatsItemSchema,
  practiceWrongStatsViewSchema,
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

describe("practiceWrongBookQuerySchema(错题清单分页入参,AXY-47)", () => {
  it("分页常量锁定:每页 20,页码上限 10000", () => {
    expect(PRACTICE_WRONG_PAGE_SIZE).toBe(20);
    expect(PRACTICE_WRONG_PAGE_MAX).toBe(10000);
  });

  it("数字页码合法值 → 原样透传", () => {
    expect(practiceWrongBookQuerySchema.parse({ page: 1 })).toEqual({
      page: 1,
    });
    expect(
      practiceWrongBookQuerySchema.parse({ page: PRACTICE_WRONG_PAGE_MAX }),
    ).toEqual({ page: PRACTICE_WRONG_PAGE_MAX });
  });

  it("字符串数字页码 → coerce 转数字(统一接口 query 直传形态)", () => {
    expect(practiceWrongBookQuerySchema.parse({ page: "2" })).toEqual({
      page: 2,
    });
  });

  it("页码 0 与负数 → practice.error.pageInvalid", () => {
    for (const page of [0, -1]) {
      const parsed = practiceWrongBookQuerySchema.safeParse({ page });
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues[0]?.message).toBe(
        "practice.error.pageInvalid",
      );
    }
  });

  it("页码超上限 → practice.error.pageInvalid", () => {
    const parsed = practiceWrongBookQuerySchema.safeParse({
      page: PRACTICE_WRONG_PAGE_MAX + 1,
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe("practice.error.pageInvalid");
  });

  it("非数字与小数页码 → practice.error.pageInvalid", () => {
    for (const page of ["abc", "1.5", Number.NaN]) {
      const parsed = practiceWrongBookQuerySchema.safeParse({ page });
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues[0]?.message).toBe(
        "practice.error.pageInvalid",
      );
    }
  });
});

describe("practiceWrongRecordViewSchema(错题快照视图契约,AXY-47)", () => {
  const validRecord = {
    id: "r1",
    questionType: "choice",
    stem: "题干",
    options: ["选项A", "选项B"],
    keyPoints: null,
    aiResult: null,
    missedKeyPoints: null,
    answer: "选项B",
    userAnswer: "选项A",
    subject: "数学",
    chapter: "第一章",
    createdAt: "2026-12-18T00:00:00.000Z",
  };

  it("客观快照(可空三列为 null)→ 通过", () => {
    expect(practiceWrongRecordViewSchema.parse(validRecord)).toEqual(
      validRecord,
    );
  });

  it("主观快照(可空三列承载要点与 AI 判定)→ 通过", () => {
    const subjective = {
      ...validRecord,
      questionType: "short_answer",
      options: null,
      keyPoints: ["要点一"],
      aiResult: "partial",
      missedKeyPoints: ["要点二"],
    };
    expect(practiceWrongRecordViewSchema.parse(subjective)).toEqual(subjective);
  });

  it("题型取值域外 → 拒绝", () => {
    const parsed = practiceWrongRecordViewSchema.safeParse({
      ...validRecord,
      questionType: "single_choice",
    });
    expect(parsed.success).toBe(false);
  });

  it("判定结果取值域外 → 拒绝", () => {
    const parsed = practiceWrongRecordViewSchema.safeParse({
      ...validRecord,
      aiResult: "skipped",
    });
    expect(parsed.success).toBe(false);
  });

  it("可空列承载非数组 → 拒绝", () => {
    const parsed = practiceWrongRecordViewSchema.safeParse({
      ...validRecord,
      keyPoints: "要点一",
    });
    expect(parsed.success).toBe(false);
  });
});

describe("practiceWrongBookViewSchema(错题清单分页视图,AXY-47)", () => {
  const view = {
    records: [],
    page: 1,
    pageSize: 20,
    total: 0,
    hasMore: false,
  };

  it("空清单视图 → 通过", () => {
    expect(practiceWrongBookViewSchema.parse(view)).toEqual(view);
  });

  it("缺 hasMore / total 越界 → 拒绝", () => {
    expect(
      practiceWrongBookViewSchema.safeParse({ ...view, hasMore: undefined })
        .success,
    ).toBe(false);
    expect(
      practiceWrongBookViewSchema.safeParse({ ...view, total: -1 }).success,
    ).toBe(false);
  });
});

describe("practiceWrongStatsSchema(章节分布视图,AXY-47)", () => {
  it("分布条目合法值 → 通过", () => {
    expect(
      practiceWrongStatsItemSchema.parse({ chapter: "第一章", count: 3 }),
    ).toEqual({ chapter: "第一章", count: 3 });
  });

  it("计数 0 与负数 → 拒绝(聚合键至少一次答错)", () => {
    for (const count of [0, -1]) {
      const parsed = practiceWrongStatsItemSchema.safeParse({
        chapter: "第一章",
        count,
      });
      expect(parsed.success).toBe(false);
    }
  });

  it("分布视图合法值 → 通过;条目缺计数 → 拒绝", () => {
    expect(
      practiceWrongStatsViewSchema.parse({
        items: [{ chapter: "第一章", count: 1 }],
      }),
    ).toEqual({ items: [{ chapter: "第一章", count: 1 }] });
    expect(
      practiceWrongStatsViewSchema.safeParse({ items: [{ chapter: "第一章" }] })
        .success,
    ).toBe(false);
  });
});
