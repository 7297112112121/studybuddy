"use client";

/**
 * 题目导航列表(布局蓝本侧栏 5 区):题号条目,已答/跳过/未答三态着色
 * (状态不只靠颜色,配文字标注),点击跳转。
 */
import { useTranslations } from "next-intl";

import type { BankQuestionView } from "@/feature/bank/validation";
import type { PracticeGradingResult } from "@/feature/practice/validation";

type QuestionNavProps = {
  questions: BankQuestionView[];
  answered: Map<string, PracticeGradingResult>;
  skipped: ReadonlySet<string>;
  currentIndex: number | null;
  onJump: (index: number) => void;
};

export default function QuestionNav({
  questions,
  answered,
  skipped,
  currentIndex,
  onJump,
}: QuestionNavProps) {
  const t = useTranslations("practice");
  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto rounded-xl border border-border bg-card p-4"
      data-testid="practice-question-nav"
    >
      {questions.map((question, index) => {
        const result = answered.get(question.id);
        const isSkipped = !result && skipped.has(question.id);
        const status = result
          ? t("page.navStatus.answered")
          : isSkipped
            ? t("page.navStatus.skipped")
            : t("page.navStatus.pending");
        const current = index === currentIndex;
        return (
          <button
            key={question.id}
            type="button"
            onClick={() => onJump(index)}
            className={`flex h-9 shrink-0 items-center justify-between gap-2 rounded-lg border px-3 text-sm transition-colors ${
              current
                ? "border-primary bg-accent text-foreground"
                : "border-border bg-muted/40 text-muted-foreground hover:bg-accent hover:text-foreground"
            }`}
          >
            <span className="min-w-0 flex-1 truncate">
              {index + 1}. {question.stem}
            </span>
            <span
              key={`${question.id}-${status}`}
              className="shrink-0 text-xs animate-in fade-in zoom-in-[1.06] duration-200 ease-out motion-reduce:animate-none"
            >
              {status}
            </span>
          </button>
        );
      })}
    </div>
  );
}
