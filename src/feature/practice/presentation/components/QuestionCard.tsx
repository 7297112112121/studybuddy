"use client";

/**
 * 单题作答卡(布局蓝本 practice-page-layout 主区 1 区、组件蓝本
 * practice-question-card(-subjective) 作答卡段):题干 + 选择题选项单选 /
 * 判断题对错切换 / 简答题多行作答区(字数提示,AXY-46);判定/批改落定
 * 后锁定。语义 token:选中主色,正确/错误态颜色由反馈卡承载,选项行只
 * 区分选中/未选中/锁定。
 */
import type { BankQuestionView } from "@/feature/bank/validation";
import { useTranslations } from "next-intl";

import Markdown from "@/components/Markdown";
import { Textarea } from "@/components/ui/textarea";
import { PRACTICE_SUBJECTIVE_ANSWER_MAX } from "@/feature/practice/validation";

type QuestionCardProps = {
  question: BankQuestionView;
  index: number;
  total: number;
  selectedAnswer: string | null;
  /** 已落定(服务端回执):作答面锁定不可再答(BR-04/BR-06)。 */
  judged: boolean;
  /** 批改等待中(主观题):作答区同步锁定,作答保留。 */
  gradingPending: boolean;
  onSelect: (answer: string) => void;
  /** 提交批改(主观题事件壳,编排落 store.submitGrading)。 */
  onSubmitGrade: () => void;
};

export default function QuestionCard({
  question,
  index,
  total,
  selectedAnswer,
  judged,
  gradingPending,
  onSelect,
  onSubmitGrade,
}: QuestionCardProps) {
  const t = useTranslations("practice");

  return (
    <div
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6 animate-in fade-in slide-in-from-right-3 duration-250 ease-out motion-reduce:animate-none"
      data-testid="practice-question-card"
    >
      <p className="text-sm text-muted-foreground">
        {t("page.questionProgress", { index: index + 1, total })}
        {" · "}
        {t(`page.questionType.${question.questionType}`)}
      </p>
      <div className="text-base font-semibold text-foreground [&_code]:font-normal [&_pre]:font-normal">
        <Markdown text={question.stem} />
      </div>
      {question.questionType === "choice" ? (
        <div
          className="flex flex-col gap-2"
          role="radiogroup"
          aria-label={t("page.optionsLabel")}
        >
          {(question.options ?? []).map((option) => {
            const selected = selectedAnswer === option;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={judged}
                onClick={() => onSelect(option)}
                className={`flex h-10 items-center rounded-lg border px-4 text-left text-sm transition-all duration-150 ease-out active:scale-[0.98] ${
                  selected
                    ? "border-primary bg-accent font-medium text-foreground"
                    : "border-border bg-muted/40 text-muted-foreground hover:bg-accent hover:text-foreground"
                } ${judged ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
              >
                {option}
              </button>
            );
          })}
        </div>
      ) : question.questionType === "short_answer" ? (
        <div
          className="flex flex-col gap-1"
          data-testid="practice-subjective-answer"
        >
          <Textarea
            value={selectedAnswer ?? ""}
            maxLength={PRACTICE_SUBJECTIVE_ANSWER_MAX}
            disabled={judged || gradingPending}
            aria-label={t("page.answerLabel")}
            placeholder={t("page.answerPlaceholder")}
            onChange={(event) => onSelect(event.target.value)}
            data-testid="practice-answer-textarea"
            className="min-h-32 resize-y"
          />
          <span className="self-end text-xs text-muted-foreground">
            {(selectedAnswer ?? "").length}/{PRACTICE_SUBJECTIVE_ANSWER_MAX}
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {(["对", "错"] as const).map((value) => {
            const selected = selectedAnswer === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                disabled={judged}
                onClick={() => onSelect(value)}
                className={`h-12 rounded-lg border text-base transition-all duration-150 ease-out active:scale-[0.98] ${
                  selected
                    ? "border-primary bg-accent font-medium text-foreground"
                    : "border-border bg-muted/40 text-muted-foreground hover:bg-accent hover:text-foreground"
                } ${judged ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
              >
                {value}
              </button>
            );
          })}
        </div>
      )}
      {question.questionType === "short_answer" && (
        <button
          type="button"
          disabled={
            judged ||
            gradingPending ||
            (selectedAnswer ?? "").trim().length === 0
          }
          onClick={onSubmitGrade}
          data-testid="practice-grade-submit"
          className={`flex h-12 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground transition-all duration-100 ease-out active:scale-[0.97] ${
            judged ||
            gradingPending ||
            (selectedAnswer ?? "").trim().length === 0
              ? "cursor-not-allowed opacity-40"
              : "hover:bg-primary/90"
          }`}
        >
          {t("page.submitGrade")}
        </button>
      )}
    </div>
  );
}
