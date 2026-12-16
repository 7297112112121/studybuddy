"use client";

/**
 * 题目条目:题型标记 + 题干;骨架壳——详情展开与清除确认(AlertDialog
 * 两段式)的交互接线归编码阶段。
 */
import { useTranslations } from "next-intl";

import type { BankQuestionView } from "@/feature/bank/validation";

export default function QuestionItem({
  question,
}: {
  question: BankQuestionView;
}) {
  const t = useTranslations("bank");

  return (
    <li
      className="rounded-lg border border-border p-4"
      data-testid="bank-question-item"
    >
      <div className="flex items-center gap-3">
        <span
          className="flex-none rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground"
          data-testid="bank-question-type"
        >
          {t(`page.questionType.${question.questionType}`)}
        </span>
        <span className="min-w-0 flex-1 text-sm text-foreground">
          {question.stem}
        </span>
        <button
          type="button"
          className="flex-none text-sm text-muted-foreground hover:text-foreground"
          data-testid="bank-question-delete"
        >
          {t("page.delete")}
        </button>
      </div>
    </li>
  );
}
