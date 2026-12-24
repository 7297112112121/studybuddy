"use client";

/**
 * 题目条目:题型标记 + 题干,详情展开(选项/答案/答案要点),清除经
 * AlertDialog 两段式确认后执行。
 */
import { useState } from "react";
import { useTranslations } from "next-intl";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { BankQuestionView } from "@/feature/bank/validation";

export default function QuestionItem({
  question,
  onRemove,
}: {
  question: BankQuestionView;
  onRemove: (questionId: string) => void;
}) {
  const t = useTranslations("bank");
  const [expanded, setExpanded] = useState(false);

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
          onClick={() => setExpanded((value) => !value)}
          className="flex-none text-sm text-muted-foreground hover:text-foreground"
          data-testid="bank-question-expand"
        >
          {t("page.expand")}
        </button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button
              type="button"
              className="flex-none text-sm text-muted-foreground hover:text-foreground"
              data-testid="bank-question-delete"
            >
              {t("page.delete")}
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("page.confirmTitle")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("page.confirmBody")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("page.cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => onRemove(question.id)}
                data-testid="bank-question-confirm-delete"
              >
                {t("page.confirmDelete")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      {expanded && (
        <div
          className="mt-3 flex flex-col gap-2 border-t border-border pt-3 text-sm text-muted-foreground"
          data-testid="bank-question-details"
        >
          {question.options !== null && (
            <div>
              <p className="mb-1 text-xs font-medium">
                {t("page.optionsLabel")}
              </p>
              <ul className="list-disc pl-5">
                {question.options.map((option) => (
                  <li key={option}>{option}</li>
                ))}
              </ul>
            </div>
          )}
          <p>
            <span className="text-xs font-medium">{t("page.answerLabel")}</span>
            {question.answer}
          </p>
          {question.keyPoints !== null && (
            <div>
              <p className="mb-1 text-xs font-medium">
                {t("page.keyPointsLabel")}
              </p>
              <ul className="list-disc pl-5">
                {question.keyPoints.map((keyPoint) => (
                  <li key={keyPoint}>{keyPoint}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
