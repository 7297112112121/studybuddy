"use client";

import { useTranslations } from "next-intl";

import type { BankQuestionView } from "@/feature/bank/validation";
import type {
  PracticeAnsweredItemView,
  PracticeGradingResult,
  PracticeJudgeResult,
  GradingPointView,
} from "@/feature/practice/validation";

import GradingPendingCard from "./GradingPendingCard";
import JudgmentFeedback from "./JudgmentFeedback";

type PracticeFeedbackSectionProps = {
  isSubjective: boolean;
  gradedForCurrent: boolean;
  graded: {
    result: PracticeGradingResult;
    points: GradingPointView[];
  } | null;
  answeredItem: PracticeAnsweredItemView | undefined;
  subjectivePending: boolean;
  subjectiveShowRetry: boolean;
  objectiveShowFeedback: boolean;
  settled: { result: PracticeJudgeResult; correctAnswer: string } | null;
  localJudge: PracticeJudgeResult | null;
  submitError: boolean;
  current: BankQuestionView | undefined;
  onRetryGrading: () => void;
  onRetrySubmit: () => void;
};

export default function PracticeFeedbackSection({
  isSubjective,
  gradedForCurrent,
  graded,
  answeredItem,
  subjectivePending,
  subjectiveShowRetry,
  objectiveShowFeedback,
  settled,
  localJudge,
  submitError,
  current,
  onRetryGrading,
  onRetrySubmit,
}: PracticeFeedbackSectionProps) {
  const t = useTranslations("practice");
  // 历史已答客观题回显(AC-3):无本轮回执/本地判定/失败态时按进度条目
  // 呈现判定结果;客观题判定值域为 correct/wrong
  const objectiveEchoResult =
    !isSubjective &&
    answeredItem !== undefined &&
    answeredItem.result !== "partial" &&
    settled === null &&
    localJudge === null &&
    !submitError
      ? answeredItem.result
      : null;

  return (
    <>
      {gradedForCurrent && graded !== null && (
        <JudgmentFeedback
          kind="grading"
          correctAnswer=""
          result={graded.result}
          points={graded.points}
        />
      )}
      {!gradedForCurrent &&
        isSubjective &&
        answeredItem?.points !== undefined && (
          <JudgmentFeedback
            kind="grading"
            correctAnswer=""
            result={answeredItem.result}
            points={answeredItem.points}
          />
        )}
      {subjectivePending && <GradingPendingCard />}
      {subjectiveShowRetry && (
        <JudgmentFeedback
          kind="retry"
          correctAnswer=""
          retryText={t("page.gradingRetryHint")}
          retryActionLabel={t("page.retryGrading")}
          onRetry={onRetryGrading}
        />
      )}
      {!isSubjective &&
        objectiveShowFeedback &&
        settled !== null &&
        current && (
          <JudgmentFeedback
            kind={settled.result}
            correctAnswer={settled.correctAnswer}
          />
        )}
      {!isSubjective &&
        objectiveShowFeedback &&
        settled === null &&
        localJudge !== null &&
        current && (
          <JudgmentFeedback kind={localJudge} correctAnswer={current.answer} />
        )}
      {!isSubjective &&
        objectiveShowFeedback &&
        submitError &&
        settled === null &&
        localJudge === null && (
          <JudgmentFeedback
            kind="retry"
            correctAnswer=""
            onRetry={onRetrySubmit}
          />
        )}
      {objectiveEchoResult !== null && current && (
        <JudgmentFeedback
          kind={objectiveEchoResult}
          correctAnswer={current.answer}
        />
      )}
    </>
  );
}
