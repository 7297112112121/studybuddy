"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";

import { ROUTES } from "@/config/routes";
import type { BankQuestionView } from "@/feature/bank/validation";
import type {
  PracticeGradingResult,
  PracticeProgressView,
} from "@/feature/practice/validation";

import ProgressPanel from "./ProgressPanel";
import QuestionNav from "./QuestionNav";

type PracticeSidePanelProps = {
  progress: PracticeProgressView;
  questions: BankQuestionView[];
  answeredMap: Map<string, PracticeGradingResult>;
  skippedSet: Set<string>;
  currentIndex: number | null;
  onJump: (index: number) => void;
};

export default function PracticeSidePanel({
  progress,
  questions,
  answeredMap,
  skippedSet,
  currentIndex,
  onJump,
}: PracticeSidePanelProps) {
  const t = useTranslations("practice");

  return (
    <aside className="flex min-h-0 min-w-0 flex-1 flex-col gap-6">
      <ProgressPanel
        answeredCount={progress.answered.length}
        skippedCount={progress.skipped.length}
        total={questions.length}
      />
      <QuestionNav
        questions={questions}
        answered={answeredMap}
        skipped={skippedSet}
        currentIndex={currentIndex}
        onJump={onJump}
      />
      <Link
        href={ROUTES.practiceWrongBook}
        className="text-sm text-[#5B5BD6] hover:underline"
        data-testid="practice-wrong-book-entry"
      >
        {t("page.wrongBookEntry")}
      </Link>
    </aside>
  );
}
