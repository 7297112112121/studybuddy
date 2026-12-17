"use client";

/**
 * 练习页组合层(布局蓝本 practice-page-layout):主区单题卡 + 判定反馈 +
 * 操作行,侧栏进度统计 + 题目导航;数据经 store 订阅,装载与作答/批改/
 * 跳题/重试就地接线;空态指引、完成态、失败态就地呈现(AC-3/4/5)。
 * 主观题分叉(AXY-46):简答题经 QuestionCard 简答变体作答,提交批改走
 * store.submitGrading(壳),批改回执/等待占位/重试态就地呈现。
 */
import { useEffect } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { ROUTES } from "@/config/routes";
import { usePracticeStore } from "@/feature/practice/presentation/store";
import type { PracticeScopeParams } from "@/feature/practice/presentation/routes";
import GradingPendingCard from "./GradingPendingCard";
import JudgmentFeedback from "./JudgmentFeedback";
import ProgressPanel from "./ProgressPanel";
import QuestionCard from "./QuestionCard";
import QuestionNav from "./QuestionNav";

type PracticePageClientProps = Partial<PracticeScopeParams>;

export default function PracticePageClient({
  subject,
  chapter,
}: PracticePageClientProps) {
  const t = useTranslations("practice");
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

  if (!subject || !chapter) {
    return (
      <div
        className="flex h-full items-center justify-center p-6"
        data-testid="practice-page"
      >
        <p className="text-sm text-muted-foreground">{t("page.entryHint")}</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-4 p-16 text-center"
        data-testid="practice-page"
      >
        <p className="text-sm text-muted-foreground">{t("page.loadFailed")}</p>
        <Button
          onClick={() =>
            void usePracticeStore
              .getState()
              .loadScope(subject, chapter)
              .catch(() => {})
          }
        >
          {t("page.retry")}
        </Button>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div
        className="flex flex-col items-center gap-4 p-16 text-center"
        data-testid="practice-empty"
      >
        <p className="text-sm text-muted-foreground">{t("page.emptyGuide")}</p>
        <Button asChild>
          <Link href={ROUTES.workbench}>{t("page.goChat")}</Link>
        </Button>
      </div>
    );
  }

  if (progress === null) {
    return (
      <div
        className="flex flex-col items-center gap-4 p-16 text-center"
        data-testid="practice-round-entry"
      >
        <p className="text-sm text-foreground">
          {scope ? `${scope.subject} · ${scope.chapter}` : null}
        </p>
        <Button
          onClick={() =>
            void usePracticeStore
              .getState()
              .beginPractice()
              .catch(() => {})
          }
        >
          {t("page.startPractice")}
        </Button>
      </div>
    );
  }

  if (progress.status === "completed") {
    return (
      <div
        className="flex flex-col items-center gap-4 p-16 text-center"
        data-testid="practice-completed"
      >
        <p className="text-base font-semibold text-foreground">
          {t("page.completedTitle")}
        </p>
        <p className="text-sm text-muted-foreground">
          {t("page.completedBody")}
        </p>
        <Button
          onClick={() =>
            void usePracticeStore
              .getState()
              .beginPractice()
              .catch(() => {})
          }
        >
          {t("page.restartPractice")}
        </Button>
      </div>
    );
  }

  const current = currentIndex !== null ? questions[currentIndex] : undefined;
  const isSubjective = current?.questionType === "short_answer";
  const answeredMap = new Map(
    progress.answered.map((a) => [a.questionId, a.result]),
  );
  const skippedSet = new Set(progress.skipped);
  const answeredItem =
    current !== undefined
      ? progress.answered.find((a) => a.questionId === current.id)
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
  const judged = isSubjective ? subjectiveJudged : judgedForCurrent;
  const objectiveShowFeedback =
    settled !== null || localJudge !== null || (!isSubjective && submitError);
  const subjectivePending = isSubjective && pending && !gradedForCurrent;
  const subjectiveShowRetry =
    isSubjective && submitError && !gradedForCurrent && !pending;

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
            onSelect={(answer) =>
              usePracticeStore.getState().selectAnswer(answer)
            }
            onSubmitGrade={() =>
              void usePracticeStore
                .getState()
                .submitGrading()
                .catch(() => {})
            }
          />
        )}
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
            onRetry={() =>
              void usePracticeStore
                .getState()
                .retryGrading()
                .catch(() => {})
            }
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
            <JudgmentFeedback
              kind={localJudge}
              correctAnswer={current.answer}
            />
          )}
        {!isSubjective &&
          objectiveShowFeedback &&
          submitError &&
          settled === null &&
          localJudge === null && (
            <JudgmentFeedback
              kind="retry"
              correctAnswer=""
              onRetry={() =>
                void usePracticeStore
                  .getState()
                  .retrySubmit()
                  .catch(() => {})
              }
            />
          )}
        <div
          className="flex h-16 flex-none items-center justify-between"
          data-testid="practice-actions"
        >
          <Button
            variant="outline"
            disabled={judged || pending}
            onClick={() =>
              void usePracticeStore
                .getState()
                .skipCurrent()
                .catch(() => {})
            }
          >
            {t("page.skip")}
          </Button>
          {!isSubjective && (
            <Button
              disabled={selectedAnswer === null || judged || pending}
              onClick={() =>
                void usePracticeStore
                  .getState()
                  .submitAnswer()
                  .catch(() => {})
              }
              data-testid="practice-submit"
            >
              {t("page.submit")}
            </Button>
          )}
        </div>
      </div>
      <aside className="flex min-h-0 flex-1 flex-col gap-6">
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
          onJump={(index) => usePracticeStore.getState().jumpTo(index)}
        />
        <Link
          href={ROUTES.practiceWrongBook}
          className="text-sm text-[#5B5BD6] hover:underline"
          data-testid="practice-wrong-book-entry"
        >
          {t("page.wrongBookEntry")}
        </Link>
      </aside>
    </div>
  );
}
