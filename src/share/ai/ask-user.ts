/**
 * AskUser 共享契约(AXY-67):AgentScope 内置 AskUser 的入参/答案/卡片数据
 * zod 契约、答案逐题校验与回传 output 文本格式化。前端表单、Next 端点、
 * 历史重建同源引用;字段保持 python wire 原形(snake_case 仅限框架协议,
 * 卡片数据为 camelCase UI 词汇)。
 */
import { z } from "zod";

/** 框架内置外部工具名(RequireExternalExecutionEvent tool_calls 判别值)。 */
export const ASK_USER_TOOL_NAME = "AskUser";

/** UI 消息流 data part 类型(非 transient,留存对话历史)。 */
export const ASK_USER_PART = "data-ask-user" as const;

/** 框架不提供 Other 选项,由卡片自动追加;模型自带保留标签一律拒收。 */
export const ASK_USER_RESERVED_OTHER_LABELS = ["其他", "Other"] as const;

/** 「其他」自由输入上限(与聊天消息上限同口径 2000 字,BR-11/BR-13)。 */
export const ASK_USER_OTHER_MAX = 2000;

/** 单次提问题数上限(框架 AskUserParams 硬界)。 */
export const ASK_USER_QUESTION_MAX = 4;

/** 单题选项数下限/上限(框架 AskUserParams 硬界)。 */
export const ASK_USER_OPTION_MIN = 2;
export const ASK_USER_OPTION_MAX = 4;

/** 题目标签 header 长度上限(框架 AskUserParams 硬界)。 */
export const ASK_USER_HEADER_MAX = 12;

/** 固定删除确认选项标签(工具侧生成题目与证据校验共用词汇,BR-05/BR-07)。 */
export const DELETE_CONFIRM_LABEL = "确认删除";
export const DELETE_CANCEL_LABEL = "取消";

/** 选项:label/description 必填;preview 协议容缺但卡片不渲染(BR-01)。 */
export const askUserOptionSchema = z.object({
  label: z.string().min(1),
  description: z.string(),
  preview: z.string().nullable().optional(),
});
export type AskUserOption = z.infer<typeof askUserOptionSchema>;

/** 单题:题内 label 唯一、批内 question 唯一(question 作为答案对应键)。 */
export const askUserQuestionSchema = z
  .object({
    question: z.string().min(1),
    header: z.string().min(1).max(ASK_USER_HEADER_MAX),
    context: z.string().nullable().optional(),
    options: z
      .array(askUserOptionSchema)
      .min(ASK_USER_OPTION_MIN)
      .max(ASK_USER_OPTION_MAX),
    multi_select: z.boolean().default(false),
  })
  .superRefine((question, ctx) => {
    const labels = question.options.map((option) => option.label);
    if (new Set(labels).size !== labels.length) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "askUser.error.duplicateOption",
      });
    }
    if (
      labels.some((label) =>
        ASK_USER_RESERVED_OTHER_LABELS.some(
          (reserved) => reserved.toLowerCase() === label.trim().toLowerCase(),
        ),
      )
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "askUser.error.reservedOtherOption",
      });
    }
  });
export type AskUserQuestion = z.infer<typeof askUserQuestionSchema>;

/** AskUser 入参:1–4 题,批内 question 严格唯一。 */
export const askUserParamsSchema = z
  .object({
    questions: z.array(askUserQuestionSchema).min(1).max(ASK_USER_QUESTION_MAX),
  })
  .superRefine((params, ctx) => {
    const keys = params.questions.map((question) => question.question);
    if (new Set(keys).size !== keys.length) {
      ctx.addIssue({
        code: "custom",
        path: ["questions"],
        message: "askUser.error.duplicateQuestion",
      });
    }
  });
export type AskUserParams = z.infer<typeof askUserParamsSchema>;

/** 单题答案:selected 为选项标签子集,other 为「其他」自由输入。 */
export const askUserAnswerSchema = z.object({
  question: z.string().min(1),
  selected: z.array(z.string()),
  other: z.string().nullable(),
});
export type AskUserAnswer = z.infer<typeof askUserAnswerSchema>;

/** 答案清单。 */
export const askUserAnswersSchema = z.array(askUserAnswerSchema);
export type AskUserAnswers = z.infer<typeof askUserAnswersSchema>;

/** 框架 AskUserMetadata:ToolResultBlock.metadata 的契约形。 */
export const askUserMetadataSchema = z.object({
  answers: askUserAnswersSchema,
});
export type AskUserMetadata = z.infer<typeof askUserMetadataSchema>;

/** 卡片状态:pending(待作答)/ answered(已作答)/ deferred(待稍后作答)。 */
export const askUserStatusSchema = z.enum(["pending", "answered", "deferred"]);
export type AskUserStatus = z.infer<typeof askUserStatusSchema>;

/** 待作答提问的稳定身份(reply_id + tool_call_id)。 */
export const askUserInvocationSchema = z.object({
  toolCallId: z.string().min(1),
  replyId: z.string().min(1),
  questions: z.array(askUserQuestionSchema).min(1).max(ASK_USER_QUESTION_MAX),
});
export type AskUserInvocation = z.infer<typeof askUserInvocationSchema>;

/** 卡片 data part 载荷(完整 data:更新时整体替换,不发送增量)。 */
export const askUserDataSchema = z.object({
  toolCallId: z.string().min(1),
  replyId: z.string().min(1),
  status: askUserStatusSchema,
  questions: z.array(askUserQuestionSchema).min(1).max(ASK_USER_QUESTION_MAX),
  answers: askUserAnswersSchema.nullable(),
});
export type AskUserData = z.infer<typeof askUserDataSchema>;

/** 答案校验错误码(UI 按码取 i18n 文案 askUser.error.*;index 为出错题序)。 */
export type AskUserValidationErrorCode =
  | "answers_count"
  | "question_mismatch"
  | "unanswered"
  | "invalid_selected"
  | "single_select_multiple"
  | "single_select_other_exclusive"
  | "other_empty"
  | "other_too_long"
  | "empty_answer";

export type AskUserValidationError = {
  code: AskUserValidationErrorCode;
  index?: number;
};

export type AskUserValidationResult =
  | { ok: true; answers: AskUserAnswers }
  | { ok: false; error: AskUserValidationError };

/**
 * 答案逐题校验(BR-02/03/04/11/13):题数与题干逐字对应、全题作答;
 * selected 标签必属该题选项且不重复;单选 selected ≤1 且 other 非空时与
 * selected 互斥、多选可与 selected 并存;other 非空时 ≤ ASK_USER_OTHER_MAX;
 * 每题至少一项(selected 非空或 other 非空)。通过时返回规范化答案(题干
 * 使用题目原文,other 空串归一 null)。骨架占位,实现归实现波次。
 */
export function validateAskUserAnswers(
  questions: AskUserQuestion[],
  answers: AskUserAnswer[],
): AskUserValidationResult {
  if (answers.length !== questions.length) {
    return { ok: false, error: { code: "answers_count" } };
  }
  const normalized: AskUserAnswers = [];
  for (let index = 0; index < questions.length; index += 1) {
    const question = questions[index]!;
    const answer = answers[index]!;
    if (answer.question !== question.question) {
      return {
        ok: false,
        error: { code: "question_mismatch", index },
      };
    }
    const labels = new Set(question.options.map((option) => option.label));
    const selected = answer.selected;
    if (
      selected.some((label) => !labels.has(label)) ||
      new Set(selected).size !== selected.length
    ) {
      return {
        ok: false,
        error: { code: "invalid_selected", index },
      };
    }
    const rawOther = answer.other ?? "";
    if (rawOther.length > ASK_USER_OTHER_MAX) {
      return {
        ok: false,
        error: { code: "other_too_long", index },
      };
    }
    const other = rawOther.trim().length > 0 ? rawOther.trim() : null;
    if (!question.multi_select && selected.length > 1) {
      return {
        ok: false,
        error: { code: "single_select_multiple", index },
      };
    }
    if (!question.multi_select && other !== null && selected.length > 0) {
      return {
        ok: false,
        error: { code: "single_select_other_exclusive", index },
      };
    }
    if (selected.length === 0 && other === null) {
      return { ok: false, error: { code: "unanswered", index } };
    }
    normalized.push({
      question: question.question,
      selected: [...selected],
      other,
    });
  }
  return { ok: true, answers: normalized };
}

/**
 * 回传 ToolResultBlock.output 文本格式(对齐框架 console 算法):逐题
 * `题干\nselected joined + other`,题间 `\n\n`。
 */
export function formatAskUserOutput(answers: AskUserAnswers): string {
  return answers
    .map((answer) => {
      const values = answer.other
        ? [...answer.selected, answer.other]
        : answer.selected;
      return `${answer.question}\n${values.join(", ")}`;
    })
    .join("\n\n");
}
