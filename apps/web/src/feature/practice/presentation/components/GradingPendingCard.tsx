"use client";

/**
 * 批改等待占位卡(组件蓝本 practice-question-card-subjective 等待态段):
 * 作答保留,批改回执未到前的过渡态;role="status" 与判定反馈同款出现动画。
 */
import { useTranslations } from "next-intl";

export default function GradingPendingCard() {
  const t = useTranslations("practice");

  return (
    <div
      role="status"
      className="flex min-h-16 items-center gap-3 rounded-xl border border-border bg-card px-6 py-4 text-muted-foreground animate-in fade-in slide-in-from-bottom-2 duration-400 ease-out motion-reduce:animate-none"
      data-testid="practice-grading-pending"
    >
      <svg
        viewBox="0 0 16 16"
        className="h-5 w-5 shrink-0 animate-spin"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="8"
          cy="8"
          r="6"
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeWidth="2"
        />
        <path
          d="M14 8A6 6 0 0 0 8 2"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <span className="text-sm leading-6">{t("page.gradingPending")}</span>
    </div>
  );
}
