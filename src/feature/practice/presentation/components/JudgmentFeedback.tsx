"use client";

/**
 * 判定反馈卡(布局蓝本主区 2 区、组件蓝本反馈卡段):对/错结论与正确
 * 答案,或判定未返回的重试提示(BR-05);语义映射:正确→primary、
 * 错误→destructive、重试→warning。
 */
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

type JudgmentFeedbackProps = {
  kind: "correct" | "wrong" | "retry";
  correctAnswer: string;
  onRetry?: () => void;
};

export default function JudgmentFeedback({
  kind,
  correctAnswer,
  onRetry,
}: JudgmentFeedbackProps) {
  const t = useTranslations("practice");
  const tone =
    kind === "correct"
      ? "border-primary text-primary"
      : kind === "wrong"
        ? "border-destructive text-destructive"
        : "border-warning text-warning-foreground";

  return (
    <div
      role="status"
      className={`flex min-h-16 items-center gap-3 rounded-xl border bg-card px-6 py-4 animate-in fade-in slide-in-from-bottom-2 zoom-in-[0.98] duration-400 ease-out motion-reduce:animate-none ${tone}`}
      data-testid="practice-judgment-feedback"
    >
      <div className="text-sm leading-6">
        <span className="font-semibold">
          {kind === "correct"
            ? t("page.correct")
            : kind === "wrong"
              ? t("page.wrong")
              : t("page.retryHint")}
        </span>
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
          {t("page.retryJudge")}
        </Button>
      )}
    </div>
  );
}
