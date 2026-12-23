/**
 * AskUser 共享契约红靶(AXY-67,D-07):入参/答案/卡片数据 schema 与
 * 答案逐题校验/输出格式化(场景 S01-S06)。校验与格式化实现前预期红。
 */
import { describe, expect, it } from "vitest";

import {
  ASK_USER_OTHER_MAX,
  askUserDataSchema,
  askUserParamsSchema,
  formatAskUserOutput,
  validateAskUserAnswers,
  type AskUserAnswer,
  type AskUserQuestion,
} from "@/share/ai/ask-user";

const singleQuestion: AskUserQuestion = {
  question: "今天先学哪一块?",
  header: "学习内容",
  context: "可选一项",
  options: [
    { label: "日历", description: "日程与计划" },
    { label: "题库", description: "刷题与错题" },
  ],
  multi_select: false,
};

describe("AskUser 参数 schema", () => {
  it("S01 接受 1-4 题合法参数并剥离不渲染的 preview 字段", () => {
    const parsed = askUserParamsSchema.parse({
      questions: [
        {
          ...singleQuestion,
          options: [
            { label: "日历", description: "日程", preview: "并排预览" },
            { label: "题库", description: "刷题" },
          ],
        },
      ],
    });
    expect(parsed.questions).toHaveLength(1);
    expect(parsed.questions[0]?.multi_select).toBe(false);
  });

  it("S01 拒绝 0 题或 5 题、少于 2 或多于 4 选项、header 超 12 字", () => {
    expect(askUserParamsSchema.safeParse({ questions: [] }).success).toBe(
      false,
    );
    expect(
      askUserParamsSchema.safeParse({
        questions: Array.from({ length: 5 }, (_, index) => ({
          ...singleQuestion,
          question: `问题${index}`,
        })),
      }).success,
    ).toBe(false);
    expect(
      askUserParamsSchema.safeParse({
        questions: [
          {
            ...singleQuestion,
            options: [{ label: "唯一", description: "d" }],
          },
        ],
      }).success,
    ).toBe(false);
    expect(
      askUserParamsSchema.safeParse({
        questions: [
          { ...singleQuestion, header: "这是一个超过十二个字的标题" },
        ],
      }).success,
    ).toBe(false);
  });

  it("S01 拒绝批内重复题干、题内重复标签与模型自带「其他」选项", () => {
    expect(
      askUserParamsSchema.safeParse({
        questions: [singleQuestion, singleQuestion],
      }).success,
    ).toBe(false);
    expect(
      askUserParamsSchema.safeParse({
        questions: [
          {
            ...singleQuestion,
            options: [
              { label: "A", description: "a" },
              { label: "A", description: "b" },
            ],
          },
        ],
      }).success,
    ).toBe(false);
    expect(
      askUserParamsSchema.safeParse({
        questions: [
          {
            ...singleQuestion,
            options: [
              { label: "其他", description: "x" },
              { label: "取消", description: "y" },
            ],
          },
        ],
      }).success,
    ).toBe(false);
  });
});

describe("validateAskUserAnswers 逐题校验", () => {
  const questions: AskUserQuestion[] = [
    singleQuestion,
    {
      question: "想练哪些?",
      header: "练习范围",
      options: [
        { label: "选择题", description: "objective" },
        { label: "简答题", description: "subjective" },
      ],
      multi_select: true,
    },
  ];

  it("S02 全题作答(单选 + 多选其他并存)通过并规范化题干", () => {
    const result = validateAskUserAnswers(questions, [
      { question: questions[0]!.question, selected: ["日历"], other: null },
      {
        question: questions[1]!.question,
        selected: ["选择题", "简答题"],
        other: "再加错题",
      },
    ]);
    expect(result).toEqual({
      ok: true,
      answers: [
        { question: questions[0]!.question, selected: ["日历"], other: null },
        {
          question: questions[1]!.question,
          selected: ["选择题", "简答题"],
          other: "再加错题",
        },
      ],
    });
  });

  it("S03 单选「其他」与普通选项互斥;多选允许并存", () => {
    const exclusive = validateAskUserAnswers(questions, [
      { question: questions[0]!.question, selected: ["日历"], other: "其他" },
      { question: questions[1]!.question, selected: ["选择题"], other: null },
    ]);
    expect(exclusive.ok).toBe(false);
    if (!exclusive.ok) {
      expect(exclusive.error).toEqual({
        code: "single_select_other_exclusive",
        index: 0,
      });
    }
    const multi = validateAskUserAnswers(questions, [
      { question: questions[0]!.question, selected: ["日历"], other: null },
      {
        question: questions[1]!.question,
        selected: ["选择题"],
        other: "补充",
      },
    ]);
    expect(multi.ok).toBe(true);
  });

  it("S04 漏答/题干不一致/标签不属于选项/单选多选均拒绝", () => {
    const missing = validateAskUserAnswers(questions, [
      { question: questions[0]!.question, selected: [], other: null },
      { question: questions[1]!.question, selected: ["选择题"], other: null },
    ]);
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error).toEqual({ code: "unanswered", index: 0 });
    }

    const mismatch = validateAskUserAnswers(questions, [
      { question: "改过的题干", selected: ["日历"], other: null },
      { question: questions[1]!.question, selected: ["选择题"], other: null },
    ]);
    expect(mismatch.ok).toBe(false);

    const badLabel = validateAskUserAnswers(questions, [
      { question: questions[0]!.question, selected: ["不存在"], other: null },
      { question: questions[1]!.question, selected: ["选择题"], other: null },
    ]);
    expect(badLabel.ok).toBe(false);

    const singleMulti = validateAskUserAnswers(questions, [
      {
        question: questions[0]!.question,
        selected: ["日历", "题库"],
        other: null,
      },
      { question: questions[1]!.question, selected: ["选择题"], other: null },
    ]);
    expect(singleMulti.ok).toBe(false);
    if (!singleMulti.ok) {
      expect(singleMulti.error).toEqual({
        code: "single_select_multiple",
        index: 0,
      });
    }
  });

  it("S05 other 超长拒绝、空答案拒绝、题数不符拒绝", () => {
    const tooLong = validateAskUserAnswers(questions, [
      {
        question: questions[0]!.question,
        selected: [],
        other: "x".repeat(ASK_USER_OTHER_MAX + 1),
      },
      { question: questions[1]!.question, selected: ["选择题"], other: null },
    ]);
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) {
      expect(tooLong.error.code).toBe("other_too_long");
    }

    const empty: AskUserAnswer[] = [
      { question: questions[0]!.question, selected: [], other: "" },
      { question: questions[1]!.question, selected: ["选择题"], other: null },
    ];
    expect(validateAskUserAnswers(questions, empty).ok).toBe(false);

    const fewer = validateAskUserAnswers(questions, [
      { question: questions[0]!.question, selected: ["日历"], other: null },
    ]);
    expect(fewer.ok).toBe(false);
    if (!fewer.ok) {
      expect(fewer.error.code).toBe("answers_count");
    }
  });

  it("S06 回传 output 文本对齐框架 console 拼接算法", () => {
    expect(
      formatAskUserOutput([
        { question: "今天先学哪一块?", selected: ["日历"], other: null },
        { question: "想练哪些?", selected: ["选择题"], other: "再加错题" },
      ]),
    ).toBe("今天先学哪一块?\n日历\n\n想练哪些?\n选择题, 再加错题");
  });
});

describe("AskUser 卡片数据 schema", () => {
  it("S07 合法 data-ask-user 载荷通过,缺 answers 拒绝", () => {
    expect(
      askUserDataSchema.safeParse({
        toolCallId: "call-1",
        replyId: "reply-1",
        status: "pending",
        questions: [singleQuestion],
        answers: null,
      }).success,
    ).toBe(true);
    expect(
      askUserDataSchema.safeParse({
        toolCallId: "call-1",
        replyId: "reply-1",
        status: "pending",
        questions: [singleQuestion],
      }).success,
    ).toBe(false);
  });
});
