"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import {
  ASK_USER_OTHER_MAX,
  validateAskUserAnswers,
  type AskUserAnswers,
  type AskUserData,
  type AskUserQuestion,
} from "@/share/ai/ask-user";

type ChatAskUserCardProps = {
  data: AskUserData;
  submitting: boolean;
  errorMessage: string | null;
  onAnswer: (input: {
    replyId: string;
    toolCallId: string;
    answers: AskUserAnswers;
  }) => void;
};

type Draft = { selected: string[]; other: string };

/**
 * 通用 AskUser 提问卡片(AXY-67,AC-1/AC-2/AC-6):单/多选 + 自动「其他」
 * 自由输入、全题作答拦截、已作答只读展示、待稍后作答提示与失效态。
 * 纯展示组件(选择/提交状态归本组件,网络动作经 onAnswer 上抛)。
 */
export default function ChatAskUserCard({
  data,
  submitting,
  errorMessage,
  onAnswer,
}: ChatAskUserCardProps) {
  const t = useTranslations("chat");
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    data.questions.map(() => ({ selected: [], other: "" })),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const answered = data.status === "answered";

  const updateDraft = (
    index: number,
    question: AskUserQuestion,
    updater: (draft: Draft) => Draft,
  ) => {
    setDrafts((prev) =>
      prev.map((draft, i) => (i === index ? updater(draft) : draft)),
    );
    setValidationError(null);
  };

  const toggleOption = (
    index: number,
    question: AskUserQuestion,
    label: string,
  ) => {
    updateDraft(index, question, (draft) => {
      if (!question.multi_select) {
        return { selected: [label], other: "" };
      }
      const has = draft.selected.includes(label);
      return {
        selected: has
          ? draft.selected.filter((item) => item !== label)
          : [...draft.selected, label],
        other: draft.other,
      };
    });
  };

  const updateOther = (
    index: number,
    question: AskUserQuestion,
    value: string,
  ) => {
    updateDraft(index, question, (draft) => ({
      selected: question.multi_select
        ? draft.selected
        : value.length > 0
          ? []
          : draft.selected,
      other: value,
    }));
  };

  const handleSubmit = () => {
    const answers = data.questions.map((question, index) => {
      const draft = drafts[index] ?? { selected: [], other: "" };
      return {
        question: question.question,
        selected: draft.selected,
        other: draft.other.trim().length > 0 ? draft.other : null,
      };
    });
    const result = validateAskUserAnswers(data.questions, answers);
    if (!result.ok) {
      setValidationError(
        result.error.code === "single_select_other_exclusive"
          ? t("askUser.otherExclusive")
          : result.error.code === "other_too_long"
            ? t("askUser.otherTooLong")
            : t("askUser.unanswered"),
      );
      return;
    }
    onAnswer({
      replyId: data.replyId,
      toolCallId: data.toolCallId,
      answers: result.answers,
    });
  };

  return (
    <div className="flex w-full max-w-xl flex-col gap-3 rounded-lg border border-border bg-card p-4 text-sm">
      {data.status === "deferred" && (
        <p className="text-xs text-muted-foreground" role="status">
          {t("askUser.deferred")}
        </p>
      )}
      {answered && (
        <p className="text-xs font-medium text-muted-foreground" role="status">
          {t("askUser.answered")}
        </p>
      )}
      {data.questions.map((question, index) => {
        const draft = drafts[index] ?? { selected: [], other: "" };
        const answer = data.answers?.find(
          (item) => item.question === question.question,
        );
        return (
          <fieldset key={question.question} className="flex flex-col gap-2">
            <legend className="flex flex-col gap-1">
              <span className="w-fit rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                {question.header}
              </span>
              <span className="font-medium">{question.question}</span>
              {question.context ? (
                <span className="text-xs text-muted-foreground">
                  {question.context}
                </span>
              ) : null}
            </legend>
            {answered ? (
              <div className="flex flex-wrap gap-2">
                {answer?.selected.map((label) => (
                  <span
                    key={label}
                    className="rounded-md border border-primary/40 bg-primary/5 px-2 py-1"
                  >
                    {label}
                  </span>
                ))}
                {answer?.other ? (
                  <span className="rounded-md border border-border px-2 py-1">
                    {answer.other}
                  </span>
                ) : null}
              </div>
            ) : (
              question.options.map((option) => (
                <label
                  key={option.label}
                  className="flex cursor-pointer items-start gap-2 rounded-md border border-border px-2 py-1.5"
                >
                  <input
                    type={question.multi_select ? "checkbox" : "radio"}
                    name={`ask-user-${index}`}
                    aria-label={option.label}
                    checked={draft.selected.includes(option.label)}
                    disabled={submitting}
                    onChange={() => toggleOption(index, question, option.label)}
                  />
                  <span>
                    <span className="font-medium">{option.label}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {option.description}
                    </span>
                  </span>
                </label>
              ))
            )}
            {!answered && (
              <textarea
                rows={2}
                maxLength={ASK_USER_OTHER_MAX}
                value={draft.other}
                disabled={submitting}
                placeholder={t("askUser.otherPlaceholder")}
                onChange={(event) =>
                  updateOther(index, question, event.target.value)
                }
                className="w-full resize-none rounded-md border border-border bg-transparent px-2 py-1 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-primary"
              />
            )}
          </fieldset>
        );
      })}
      {validationError && (
        <p className="text-xs text-destructive" role="alert">
          {validationError}
        </p>
      )}
      {errorMessage && (
        <p className="text-xs text-destructive" role="alert">
          {errorMessage}
        </p>
      )}
      {!answered && (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("askUser.submit")}
          </button>
        </div>
      )}
    </div>
  );
}
