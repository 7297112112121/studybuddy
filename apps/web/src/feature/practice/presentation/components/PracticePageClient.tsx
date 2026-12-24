"use client";

/**
 * 练习页组合层(布局蓝本 practice-page-layout):主区单题卡 + 判定反馈 +
 * 操作行,侧栏进度统计 + 题目导航;数据经 store 订阅,装载与作答/批改/
 * 跳题/重试就地接线;空态指引、完成态、失败态就地呈现(AC-3/4/5)。
 * 主观题分叉(AXY-46):简答题经 QuestionCard 简答变体作答,提交批改走
 * store.submitGrading(壳),批改回执/等待占位/重试态就地呈现。
 */
import type { PracticeScopeParams } from "@/feature/practice/presentation/routes";

import PracticeActionBar from "./PracticeActionBar";
import PracticeFeedbackSection from "./PracticeFeedbackSection";
import PracticeSidePanel from "./PracticeSidePanel";
import {
  PracticeCompletedView,
  PracticeEmptyView,
  PracticeEntryHint,
  PracticeLoadErrorView,
  PracticeRoundEntryView,
} from "./PracticeStatusViews";
import QuestionCard from "./QuestionCard";
import { usePracticePageClient } from "./usePracticePageClient";

type PracticePageClientProps = Partial<PracticeScopeParams>;

export default function PracticePageClient({
  subject,
  chapter,
}: PracticePageClientProps) {
  const {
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
  } = usePracticePageClient({ subject, chapter });

  if (!subject || !chapter) {
    return <PracticeEntryHint />;
  }

  if (loadError) {
    return <PracticeLoadErrorView onRetry={retryLoad} />;
  }

  if (questions.length === 0) {
    return <PracticeEmptyView />;
  }

  if (progress === null) {
    return <PracticeRoundEntryView scope={scope} onStart={beginPractice} />;
  }

  if (progress.status === "completed") {
    return <PracticeCompletedView onRestart={beginPractice} />;
  }

  return (
    <div className="flex h-full min-h-0 gap-6 p-6" data-testid="practice-page">
      <div className="flex min-h-0 min-w-0 flex-[2] flex-col gap-6">
        {current && (
          <QuestionCard
            key={current.id}
            question={current}
            index={currentIndex ?? 0}
            total={questions.length}
            selectedAnswer={selectedAnswer}
            judged={judged}
            gradingPending={subjectivePending}
            onSelect={selectAnswer}
            onSubmitGrade={submitGrading}
          />
        )}
        <PracticeFeedbackSection
          isSubjective={isSubjective}
          gradedForCurrent={gradedForCurrent}
          graded={graded}
          answeredItem={answeredItem}
          subjectivePending={subjectivePending}
          subjectiveShowRetry={subjectiveShowRetry}
          objectiveShowFeedback={objectiveShowFeedback}
          settled={settled}
          localJudge={localJudge}
          submitError={submitError}
          current={current}
          onRetryGrading={retryGrading}
          onRetrySubmit={retrySubmit}
        />
        <PracticeActionBar
          isSubjective={isSubjective}
          judged={judged}
          pending={pending}
          selectedAnswer={selectedAnswer}
          onSkip={skipCurrent}
          onSubmit={submitAnswer}
        />
      </div>
      <PracticeSidePanel
        progress={progress}
        questions={questions}
        answeredMap={answeredMap}
        skippedSet={skippedSet}
        currentIndex={currentIndex}
        onJump={jumpTo}
      />
    </div>
  );
}
