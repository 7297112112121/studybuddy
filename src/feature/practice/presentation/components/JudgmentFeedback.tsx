"use client";

/**
 * 判定反馈卡(布局蓝本主区 2 区、组件蓝本 practice-question-card(-subjective)
 * 反馈卡段):客观对/错结论与正确答案、判定未返回重试提示(BR-05),及
 * 主观批改回执(AXY-46:三值判定徽标 + 逐点点评列表);语义映射:正确→
 * primary、错误→destructive、未答全/重试→warning。
 */
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import type { GradingPointView } from "@/feature/practice/validation";
import type { PracticeGradingResult } from "@/feature/practice/validation";

import GradingFeedbackCard from "./GradingFeedbackCard";

type JudgmentFeedbackProps = {
  kind: "correct" | "wrong" | "retry" | "grading";
  correctAnswer: string;
  /** 批改回执三值判定(grading 态必带)。 */
  result?: PracticeGradingResult;
  /** 批改逐点点评列表(grading 态必带,AC-3 回显同形)。 */
  points?: GradingPointView[];
  /** 重试文案覆盖(主观批改:批改未返回)。 */
  retryText?: string;
  /** 重试按钮文案覆盖(主观批改:重试批改)。 */
  retryActionLabel?: string;
  onRetry?: () => void;
};

export default function JudgmentFeedback({
  kind,
  correctAnswer,
  result,
  points,
  retryText,
  retryActionLabel,
  onRetry,
}: JudgmentFeedbackProps) {
  const t = useTranslations("practice");
  const gradingTone =
    result === "correct"
      ? "border-primary text-primary"
      : result === "wrong"
        ? "border-destructive text-destructive"
        : "border-warning text-warning-foreground";
  const tone =
    kind === "correct"
      ? "border-primary text-primary"
      : kind === "wrong"
        ? "border-destructive text-destructive"
        : kind === "grading"
          ? gradingTone
          : "border-warning text-warning-foreground";
  const verdictLabel =
    kind === "correct"
      ? t("page.correct")
      : kind === "wrong"
        ? t("page.wrong")
        : kind === "grading"
          ? result === "correct"
            ? t("page.correct")
            : result === "wrong"
              ? t("page.wrong")
              : t("page.partial")
          : (retryText ?? t("page.retryHint"));

  if (kind === "grading" && result !== undefined) {
    return (
      <GradingFeedbackCard
        tone={tone}
        verdictLabel={verdictLabel}
        points={points ?? []}
      />
    );
  }

  return (
    <div
      role="status"
      className={`flex min-h-16 items-center gap-3 rounded-xl border bg-card px-6 py-4 animate-in fade-in slide-in-from-bottom-2 zoom-in-[0.98] duration-400 ease-out motion-reduce:animate-none ${tone}`}
      data-testid="practice-judgment-feedback"
    >
      <div className="text-sm leading-6">
        <span className="font-semibold">{verdictLabel}</span>
        {kind !== "retry" && (
          <span className="ml-2 text-muted-foreground">
            {t("page.correctAnswerPrefix")}
            {correctAnswer}
          </span>
        )}
      </div>
      {kind === "retry" && onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          data-testid="practice-retry-button"
        >
          {retryActionLabel ?? t("page.retryJudge")}
        </Button>
      )}
    </div>
  );
}
