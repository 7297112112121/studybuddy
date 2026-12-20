"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

type PracticeActionBarProps = {
  isSubjective: boolean;
  judged: boolean;
  pending: boolean;
  selectedAnswer: string | null;
  onSkip: () => void;
  onSubmit: () => void;
};

export default function PracticeActionBar({
  isSubjective,
  judged,
  pending,
  selectedAnswer,
  onSkip,
  onSubmit,
}: PracticeActionBarProps) {
  const t = useTranslations("practice");

  return (
    <div
      className="flex h-16 flex-none items-center justify-between"
      data-testid="practice-actions"
    >
      <Button variant="outline" disabled={judged || pending} onClick={onSkip}>
        {t("page.skip")}
      </Button>
      {!isSubjective && (
        <Button
          disabled={selectedAnswer === null || judged || pending}
          onClick={onSubmit}
          data-testid="practice-submit"
        >
          {t("page.submit")}
        </Button>
      )}
    </div>
  );
}
