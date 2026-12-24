"use client";

import { useEffect } from "react";

import { usePracticeStore } from "@/feature/practice/presentation/store";
import type { PracticeScopeParams } from "@/feature/practice/presentation/routes";

export function usePracticePageClient({
  subject,
  chapter,
}: Partial<PracticeScopeParams>) {
  const scope = usePracticeStore((s) => s.scope);
  const questions = usePracticeStore((s) => s.questions);
  const progress = usePracticeStore((s) => s.progress);
  const currentIndex = usePracticeStore((s) => s.currentIndex);
  const selectedAnswer = usePracticeStore((s) => s.selectedAnswer);
  const localJudge = usePracticeStore((s) => s.localJudge);
  const settled = usePracticeStore((s) => s.settled);
  const graded = usePracticeStore((s) => s.graded);
  const pending = usePracticeStore((s) => s.pending);
  const submitError = usePracticeStore((s) => s.submitError);
  const loadError = usePracticeStore((s) => s.loadError);

  useEffect(() => {
    if (subject && chapter) {
      void usePracticeStore
        .getState()
        .loadScope(subject, chapter)
        .catch(() => {});
    }
  }, [subject, chapter]);

  const current = currentIndex !== null ? questions[currentIndex] : undefined;
  const isSubjective = current?.questionType === "short_answer";
  const answeredMap = new Map(
    (progress?.answered ?? []).map((a) => [a.questionId, a.result]),
  );
  const skippedSet = new Set(progress?.skipped ?? []);
  const answeredItem =
    current !== undefined
      ? progress?.answered.find((a) => a.questionId === current.id)
      : undefined;
  const judgedForCurrent =
    settled !== null &&
    current !== undefined &&
    settled.questionId === current.id;
  const gradedForCurrent =
    graded !== null &&
    current !== undefined &&
    graded.questionId === current.id;
  // 主观题落定面:本轮批改回执或历史已答条目(AC-3 回显)均承载锁定
  const subjectiveJudged =
    gradedForCurrent ||
    (isSubjective && answeredItem !== undefined && !gradedForCurrent);
  // 客观题落定面:本轮判定回执或历史已答条目(AC-3 回显)均承载锁定
  const objectiveJudged =
    judgedForCurrent ||
    (!isSubjective && answeredItem !== undefined && !judgedForCurrent);
  const judged = isSubjective ? subjectiveJudged : objectiveJudged;
  const objectiveShowFeedback =
    settled !== null || localJudge !== null || (!isSubjective && submitError);
  const subjectivePending = isSubjective && pending && !gradedForCurrent;
  const subjectiveShowRetry =
    isSubjective && submitError && !gradedForCurrent && !pending;

  const retryLoad = () => {
    if (subject && chapter) {
      void usePracticeStore
        .getState()
        .loadScope(subject, chapter)
        .catch(() => {});
    }
  };
  const beginPractice = () => {
    void usePracticeStore
      .getState()
      .beginPractice()
      .catch(() => {});
  };
  const selectAnswer = (answer: string) => {
    usePracticeStore.getState().selectAnswer(answer);
  };
  const submitGrading = () => {
    void usePracticeStore
      .getState()
      .submitGrading()
      .catch(() => {});
  };
  const retryGrading = () => {
    void usePracticeStore
      .getState()
      .retryGrading()
      .catch(() => {});
  };
  const retrySubmit = () => {
    void usePracticeStore
      .getState()
      .retrySubmit()
      .catch(() => {});
  };
  const skipCurrent = () => {
    void usePracticeStore
      .getState()
      .skipCurrent()
      .catch(() => {});
  };
  const submitAnswer = () => {
    void usePracticeStore
      .getState()
      .submitAnswer()
      .catch(() => {});
  };
  const jumpTo = (index: number) => usePracticeStore.getState().jumpTo(index);

  return {
    scope,
    questions,
    progress,
    currentIndex,
    selectedAnswer,
    localJudge,
    settled,
    graded,
    pending,
    submitError,
    loadError,
    current,
    isSubjective,
    answeredMap,
    skippedSet,
    answeredItem,
    gradedForCurrent,
    judged,
    objectiveShowFeedback,
    subjectivePending,
    subjectiveShowRetry,
    retryLoad,
    beginPractice,
    selectAnswer,
    submitGrading,
    retryGrading,
    retrySubmit,
    skipCurrent,
    submitAnswer,
    jumpTo,
  };
}
