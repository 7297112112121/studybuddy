/**
 * 题库域 wire 契约锁定测试(锁定用例:常量字面、错误文案 key 与边界值
 * ——改动即有意变更,须同步本测试):题型取值域、单题交叉校验(选择题
 * 带完整选项且答案命中、判断题限对/错、简答题必带要点)、整批界限、
 * 查询参数双必填与视图形状。零桩直测,纯 zod 契约。
 */
import { describe, expect, it } from "vitest";

import {
  BANK_ANSWER_MAX,
  BANK_CHAPTER_MAX,
  BANK_KEY_POINT_MAX,
  BANK_KEY_POINTS_MAX_COUNT,
  BANK_OPTION_MAX,
  BANK_OPTIONS_MAX_COUNT,
  BANK_OPTIONS_MIN_COUNT,
  BANK_STEM_MAX,
  BANK_SUBJECT_MAX,
  MAX_BANK_QUESTIONS_PER_BATCH,
  TRUE_FALSE_ANSWERS,
  BANK_QUESTION_TYPES,
  bankQuestionInputSchema,
  bankQuestionViewSchema,
  bankQuestionsCreateInputSchema,
  bankQuestionsQuerySchema,
  bankSubjectViewSchema,
  bankTreeViewSchema,
} from "@/feature/bank/validation";

/** 取失败结果全部 issue 文案(错误文案 key),供文案锁断言。 */
function rejectedKeys(
  value: unknown,
  schema: { safeParse: (v: unknown) => unknown },
): string[] {
  const result = schema.safeParse(value) as {
    success: boolean;
    error?: { issues: Array<{ message: string }> };
  };
  expect(result.success, JSON.stringify(value)).toBe(false);
  return result.error!.issues.map((issue) => issue.message);
}

/** 单题入参造数基座:选择题形态,字段全显式。 */
function choiceQuestion(overrides: Record<string, unknown> = {}) {
  return {
    type: "choice",
    stem: "OSI 参考模型共分为几层?",
    options: ["四层", "五层", "六层", "七层"],
    answer: "七层",
    keyPoints: null,
    ...overrides,
  };
}

describe("题库域常量:契约字面锁定", () => {
  it("题型取值域恰为三型", () => {
    expect(BANK_QUESTION_TYPES).toEqual([
      "choice",
      "true_false",
      "short_answer",
    ]);
  });

  it("判断题答案取值域限对/错", () => {
    expect(TRUE_FALSE_ANSWERS).toEqual(["对", "错"]);
  });

  it("整批与字段界限常量逐字锁定", () => {
    expect(MAX_BANK_QUESTIONS_PER_BATCH).toBe(50);
    expect(BANK_SUBJECT_MAX).toBe(50);
    expect(BANK_CHAPTER_MAX).toBe(50);
    expect(BANK_STEM_MAX).toBe(500);
    expect(BANK_OPTION_MAX).toBe(200);
    expect(BANK_OPTIONS_MIN_COUNT).toBe(2);
    expect(BANK_OPTIONS_MAX_COUNT).toBe(8);
    expect(BANK_ANSWER_MAX).toBe(500);
    expect(BANK_KEY_POINT_MAX).toBe(200);
    expect(BANK_KEY_POINTS_MAX_COUNT).toBe(10);
  });
});

describe("bankQuestionInputSchema:题型与必填", () => {
  it.each([
    ["选择题", choiceQuestion()],
    [
      "判断题",
      choiceQuestion({ type: "true_false", options: null, answer: "对" }),
    ],
    [
      "简答题",
      choiceQuestion({
        type: "short_answer",
        options: null,
        answer: "客户端发 SYN,服务端回 SYN+ACK,客户端再回 ACK。",
        keyPoints: ["SYN", "SYN+ACK", "ACK"],
      }),
    ],
  ])("接受:%s 合法形态", (_label, question) => {
    expect(bankQuestionInputSchema.safeParse(question).success).toBe(true);
  });

  it("拒绝:题型越域", () => {
    expect(
      rejectedKeys(choiceQuestion({ type: "single" }), bankQuestionInputSchema),
    ).toContain("bank.error.invalidType");
  });

  it("拒绝:题干为空", () => {
    expect(
      rejectedKeys(choiceQuestion({ stem: "" }), bankQuestionInputSchema),
    ).toContain("bank.error.stemRequired");
  });

  it.each([
    [`${BANK_STEM_MAX} 字上界`, "字".repeat(BANK_STEM_MAX), true],
    [`${BANK_STEM_MAX + 1} 字越界`, "字".repeat(BANK_STEM_MAX + 1), false],
  ])("题干边界:%s", (_label, stem, accepted) => {
    expect(
      bankQuestionInputSchema.safeParse(choiceQuestion({ stem })).success,
    ).toBe(accepted);
    if (!accepted) {
      expect(
        rejectedKeys(choiceQuestion({ stem }), bankQuestionInputSchema),
      ).toContain("bank.error.stemTooLong");
    }
  });

  it("拒绝:答案为空", () => {
    expect(
      rejectedKeys(choiceQuestion({ answer: "" }), bankQuestionInputSchema),
    ).toContain("bank.error.answerRequired");
  });

  it.each([
    [`${BANK_ANSWER_MAX} 字上界`, "答".repeat(BANK_ANSWER_MAX), true],
    [`${BANK_ANSWER_MAX + 1} 字越界`, "答".repeat(BANK_ANSWER_MAX + 1), false],
  ])("答案边界:%s", (_label, answer, accepted) => {
    // 简答形态承载答案边界(选择题形态受「答案须命中选项」交叉约束)
    expect(
      bankQuestionInputSchema.safeParse(
        choiceQuestion({
          type: "short_answer",
          options: null,
          answer,
          keyPoints: ["要点"],
        }),
      ).success,
    ).toBe(accepted);
  });
});

describe("bankQuestionInputSchema:选择题交叉校验(BR)", () => {
  it.each([
    ["选项缺省(null)", choiceQuestion({ options: null })],
    ["选项为空数组", choiceQuestion({ options: [] })],
    ["仅一个选项", choiceQuestion({ options: ["甲"] })],
  ])("拒绝:%s(必须带完整选项)", (_label, question) => {
    expect(rejectedKeys(question, bankQuestionInputSchema)).toContain(
      "bank.error.optionsRequired",
    );
  });

  it.each([
    [`${BANK_OPTIONS_MIN_COUNT} 个下界`, ["甲", "乙"], true],
    [
      `${BANK_OPTIONS_MAX_COUNT} 个上界`,
      Array.from({ length: BANK_OPTIONS_MAX_COUNT }, (_v, i) => `选项${i}`),
      true,
    ],
    [
      `${BANK_OPTIONS_MAX_COUNT + 1} 个越界`,
      Array.from({ length: BANK_OPTIONS_MAX_COUNT + 1 }, (_v, i) => `选项${i}`),
      false,
    ],
  ])("选项数量边界:%s", (_label, options, accepted) => {
    // 答案随选项首位对齐,不触发「答案未命中选项」交叉文案
    expect(
      bankQuestionInputSchema.safeParse(
        choiceQuestion({ options, answer: options[0] }),
      ).success,
    ).toBe(accepted);
  });

  it("拒绝:选项内容为空串", () => {
    expect(
      rejectedKeys(
        choiceQuestion({ options: ["甲", ""] }),
        bankQuestionInputSchema,
      ),
    ).toContain("bank.error.optionRequired");
  });

  it.each([
    [`${BANK_OPTION_MAX} 字上界`, "项".repeat(BANK_OPTION_MAX), true],
    [`${BANK_OPTION_MAX + 1} 字越界`, "项".repeat(BANK_OPTION_MAX + 1), false],
  ])("单选项边界:%s", (_label, option, accepted) => {
    expect(
      bankQuestionInputSchema.safeParse(
        choiceQuestion({ options: [option, "乙"], answer: option }),
      ).success,
    ).toBe(accepted);
    if (!accepted) {
      expect(
        rejectedKeys(
          choiceQuestion({ options: [option, "乙"] }),
          bankQuestionInputSchema,
        ),
      ).toContain("bank.error.optionTooLong");
    }
  });

  it("拒绝:正确答案未命中选项", () => {
    expect(
      rejectedKeys(choiceQuestion({ answer: "八层" }), bankQuestionInputSchema),
    ).toContain("bank.error.answerNotInOptions");
  });

  it("接受:简答题形态允许同时携带选项与要点(字段可空性对题型不交叉锁定)", () => {
    expect(
      bankQuestionInputSchema.safeParse(
        choiceQuestion({
          type: "short_answer",
          answer: "任意文本",
          keyPoints: ["要点"],
        }),
      ).success,
    ).toBe(true);
  });
});

describe("bankQuestionInputSchema:判断题交叉校验(BR)", () => {
  it.each(TRUE_FALSE_ANSWERS)("接受:答案为「%s」", (answer) => {
    expect(
      bankQuestionInputSchema.safeParse(
        choiceQuestion({ type: "true_false", options: null, answer }),
      ).success,
    ).toBe(true);
  });

  it.each([
    ["√", "非取值域符号"],
    ["正确", "同义改写"],
    ["对错", "双答案拼接"],
  ])("拒绝:判断题答案为 %s(%s)", (answer) => {
    expect(
      rejectedKeys(
        choiceQuestion({ type: "true_false", options: null, answer }),
        bankQuestionInputSchema,
      ),
    ).toContain("bank.error.invalidTrueFalseAnswer");
  });
});

describe("bankQuestionInputSchema:简答题交叉校验(BR)", () => {
  it.each([
    ["要点缺省(null)", null],
    ["要点为空数组", []],
  ])("拒绝:%s(必须带答案要点)", (_label, keyPoints) => {
    expect(
      rejectedKeys(
        choiceQuestion({ type: "short_answer", options: null, keyPoints }),
        bankQuestionInputSchema,
      ),
    ).toContain("bank.error.keyPointsRequired");
  });

  it.each([
    [
      `${BANK_KEY_POINTS_MAX_COUNT} 条上界`,
      Array.from({ length: BANK_KEY_POINTS_MAX_COUNT }, (_v, i) => `要点${i}`),
      true,
    ],
    [
      `${BANK_KEY_POINTS_MAX_COUNT + 1} 条越界`,
      Array.from(
        { length: BANK_KEY_POINTS_MAX_COUNT + 1 },
        (_v, i) => `要点${i}`,
      ),
      false,
    ],
  ])("要点数量边界:%s", (_label, keyPoints, accepted) => {
    expect(
      bankQuestionInputSchema.safeParse(
        choiceQuestion({ type: "short_answer", options: null, keyPoints }),
      ).success,
    ).toBe(accepted);
  });

  it("拒绝:要点内容为空串", () => {
    expect(
      rejectedKeys(
        choiceQuestion({
          type: "short_answer",
          options: null,
          keyPoints: ["要点", ""],
        }),
        bankQuestionInputSchema,
      ),
    ).toContain("bank.error.keyPointRequired");
  });

  it.each([
    [`${BANK_KEY_POINT_MAX} 字上界`, "点".repeat(BANK_KEY_POINT_MAX), true],
    [
      `${BANK_KEY_POINT_MAX + 1} 字越界`,
      "点".repeat(BANK_KEY_POINT_MAX + 1),
      false,
    ],
  ])("单要点边界:%s", (_label, keyPoint, accepted) => {
    expect(
      bankQuestionInputSchema.safeParse(
        choiceQuestion({
          type: "short_answer",
          options: null,
          keyPoints: [keyPoint],
        }),
      ).success,
    ).toBe(accepted);
  });
});

describe("bankQuestionsCreateInputSchema:整批界限与科目章节", () => {
  it("接受:单题合法批次", () => {
    expect(
      bankQuestionsCreateInputSchema.safeParse({
        subject: "计算机网络",
        chapter: "第三章",
        questions: [choiceQuestion()],
      }).success,
    ).toBe(true);
  });

  it.each([
    [
      "科目缺省(缺参)",
      { chapter: "第三章", questions: [choiceQuestion()] },
      "bank.error.subjectRequired",
    ],
    [
      "科目为空",
      { subject: "", chapter: "第三章", questions: [choiceQuestion()] },
      "bank.error.subjectRequired",
    ],
    [
      "章节缺省(缺参)",
      { subject: "计算机网络", questions: [choiceQuestion()] },
      "bank.error.chapterRequired",
    ],
    [
      "章节为空",
      { subject: "计算机网络", chapter: "", questions: [choiceQuestion()] },
      "bank.error.chapterRequired",
    ],
  ])("拒绝:%s", (_label, input, expectedKey) => {
    expect(rejectedKeys(input, bankQuestionsCreateInputSchema)).toContain(
      expectedKey,
    );
  });

  it.each([
    [`${BANK_SUBJECT_MAX} 字上界`, "科".repeat(BANK_SUBJECT_MAX), true],
    [
      `${BANK_SUBJECT_MAX + 1} 字越界`,
      "科".repeat(BANK_SUBJECT_MAX + 1),
      false,
    ],
  ])("科目边界:%s", (_label, subject, accepted) => {
    const result = bankQuestionsCreateInputSchema.safeParse({
      subject,
      chapter: "第三章",
      questions: [choiceQuestion()],
    });
    expect(result.success).toBe(accepted);
    if (!accepted) {
      expect(
        rejectedKeys(
          { subject, chapter: "第三章", questions: [choiceQuestion()] },
          bankQuestionsCreateInputSchema,
        ),
      ).toContain("bank.error.subjectTooLong");
    }
  });

  it.each([
    [`${BANK_CHAPTER_MAX} 字上界`, "章".repeat(BANK_CHAPTER_MAX), true],
    [
      `${BANK_CHAPTER_MAX + 1} 字越界`,
      "章".repeat(BANK_CHAPTER_MAX + 1),
      false,
    ],
  ])("章节边界:%s", (_label, chapter, accepted) => {
    const result = bankQuestionsCreateInputSchema.safeParse({
      subject: "计算机网络",
      chapter,
      questions: [choiceQuestion()],
    });
    expect(result.success).toBe(accepted);
    if (!accepted) {
      expect(
        rejectedKeys(
          { subject: "计算机网络", chapter, questions: [choiceQuestion()] },
          bankQuestionsCreateInputSchema,
        ),
      ).toContain("bank.error.chapterTooLong");
    }
  });

  it("拒绝:批次为空(整批原子,零题不入)", () => {
    expect(
      rejectedKeys(
        { subject: "计算机网络", chapter: "第三章", questions: [] },
        bankQuestionsCreateInputSchema,
      ),
    ).toContain("bank.error.emptyBatch");
  });

  it.each([
    [
      `${MAX_BANK_QUESTIONS_PER_BATCH} 题上界`,
      MAX_BANK_QUESTIONS_PER_BATCH,
      true,
    ],
    [
      `${MAX_BANK_QUESTIONS_PER_BATCH + 1} 题越界`,
      MAX_BANK_QUESTIONS_PER_BATCH + 1,
      false,
    ],
  ])("批次数量边界:%s", (_label, count, accepted) => {
    const questions = Array.from({ length: count }, (_v, i) =>
      choiceQuestion({ stem: `题${i}` }),
    );
    const result = bankQuestionsCreateInputSchema.safeParse({
      subject: "计算机网络",
      chapter: "第三章",
      questions,
    });
    expect(result.success).toBe(accepted);
    if (!accepted) {
      expect(
        rejectedKeys(
          { subject: "计算机网络", chapter: "第三章", questions },
          bankQuestionsCreateInputSchema,
        ),
      ).toContain("bank.error.batchTooLarge");
    }
  });

  it("拒绝:批内任一题越域即整批拒绝(题干空)", () => {
    expect(
      bankQuestionsCreateInputSchema.safeParse({
        subject: "计算机网络",
        chapter: "第三章",
        questions: [choiceQuestion(), choiceQuestion({ stem: "" })],
      }).success,
    ).toBe(false);
  });
});

describe("bankQuestionsQuerySchema:科目章节双必填(缺参文案)", () => {
  it("拒绝:两参全缺,双文案齐现", () => {
    const keys = rejectedKeys({}, bankQuestionsQuerySchema);
    expect(keys).toContain("bank.error.subjectRequired");
    expect(keys).toContain("bank.error.chapterRequired");
  });

  it("拒绝:仅缺科目,科目文案现", () => {
    expect(
      rejectedKeys({ chapter: "第三章" }, bankQuestionsQuerySchema),
    ).toContain("bank.error.subjectRequired");
  });

  it("拒绝:科目空串", () => {
    expect(
      rejectedKeys(
        { subject: "", chapter: "第三章" },
        bankQuestionsQuerySchema,
      ),
    ).toContain("bank.error.subjectRequired");
  });

  it("接受:双参齐备", () => {
    expect(
      bankQuestionsQuerySchema.safeParse({
        subject: "计算机网络",
        chapter: "第三章",
      }).success,
    ).toBe(true);
  });
});

describe("题库视图 schema:wire 形状", () => {
  it("题目视图:全字段合法载荷接受,可空字段允许 null", () => {
    expect(
      bankQuestionViewSchema.safeParse({
        id: "q-1",
        questionType: "choice",
        stem: "OSI 参考模型共分为几层?",
        options: ["甲", "乙"],
        answer: "甲",
        keyPoints: null,
        subject: "计算机网络",
        chapter: "第三章",
      }).success,
    ).toBe(true);
  });

  it("题目视图:questionType 越域拒绝", () => {
    expect(
      bankQuestionViewSchema.safeParse({
        id: "q-1",
        questionType: "filling",
        stem: "题干",
        options: null,
        answer: "答案",
        keyPoints: null,
        subject: "计算机网络",
        chapter: "第三章",
      }).success,
    ).toBe(false);
  });

  it("科目分组视图:科目名 + 章节分组集合(章节含计数)", () => {
    expect(
      bankSubjectViewSchema.safeParse({
        subject: "计算机网络",
        chapters: [{ chapter: "第三章", count: 2 }],
      }).success,
    ).toBe(true);
  });

  it("分组索引:科目数组顶层形状", () => {
    expect(
      bankTreeViewSchema.safeParse([
        { subject: "计算机网络", chapters: [{ chapter: "第三章", count: 1 }] },
        { subject: "高等数学", chapters: [] },
      ]).success,
    ).toBe(true);
  });
});
