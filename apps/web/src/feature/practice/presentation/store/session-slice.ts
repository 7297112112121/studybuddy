import type { StateCreator } from "zustand";

import { fetchBankQuestions } from "@/feature/bank/requests";
import type { BankQuestionView } from "@/feature/bank/validation";
import {
  fetchPracticeProgress,
  skipPracticeQuestion,
  startPractice as startPracticeRequest,
} from "@/feature/practice/requests";
import type { PracticeProgressView } from "@/feature/practice/validation";
import type { PracticeState, SessionSlice } from "./types";

/** 作用:定位下一未答题目索引(已答与已跳过均不算待答,BR-10);全部
 *  处理完毕返回 null(完成态由 progress.status 承载)。 */
function findNextUnanswered(
  questions: BankQuestionView[],
  progress: PracticeProgressView | null,
): number | null {
  const handled = new Set([
    ...(progress?.answered ?? []).map((item) => item.questionId),
    ...(progress?.skipped ?? []),
  ]);
  const index = questions.findIndex((question) => !handled.has(question.id));
  return index === -1 ? null : index;
}

/** 装载/进度/导航切片:范围装载、开始练习与题目导航编排。 */
export const createSessionSlice: StateCreator<
  PracticeState,
  [],
  [],
  SessionSlice
> = (set, get) => {
  /** 装载序号(竞态守卫:仅最新一次装载可写状态,过期回执丢弃)。 */
  let loadScopeSeq = 0;

  return {
    scope: null,
    questions: [],
    progress: null,
    currentIndex: null,
    pending: false,
    loadError: false,
    loadScope: async (subject, chapter) => {
      const seq = ++loadScopeSeq;
      set({ loadError: false });
      const [bankResult, progressResult] = await Promise.all([
        fetchBankQuestions(subject, chapter),
        fetchPracticeProgress(subject, chapter),
      ]);
      if (seq !== loadScopeSeq) return;
      if (!bankResult.ok || !progressResult.ok) {
        set({ loadError: true });
        return;
      }
      // 全题型入库序(AXY-46 BR-02:简答题以批改判定计入轮次)
      const questions = bankResult.data;
      const progress = progressResult.data;
      set({
        scope: { subject, chapter },
        questions,
        progress,
        currentIndex: findNextUnanswered(questions, progress),
      });
    },
    beginPractice: async () => {
      const { scope, questions } = get();
      if (!scope) return;
      const result = await startPracticeRequest(scope);
      if (!result.ok) return;
      // 空章错误码交由调用侧空态指引;成功即写进度并定位下一未答
      const progress = result.data;
      set({
        progress,
        currentIndex: findNextUnanswered(questions, progress),
      });
    },
    skipCurrent: async () => {
      const { scope, questions, progress, currentIndex } = get();
      const question =
        currentIndex === null ? undefined : questions[currentIndex];
      if (!scope || !question) return;
      set({ pending: true });
      const result = await skipPracticeQuestion({
        subject: scope.subject,
        chapter: scope.chapter,
        questionId: question.id,
      });
      if (!result.ok) {
        set({ pending: false });
        return;
      }
      // 乐观更新 skipped 并跳转下一未答;跳过暂存一并清除
      const nextProgress: PracticeProgressView = {
        status: progress?.status ?? "in_progress",
        answered: progress?.answered ?? [],
        skipped: progress?.skipped?.includes(question.id)
          ? progress.skipped
          : [...(progress?.skipped ?? []), question.id],
      };
      set({
        pending: false,
        progress: nextProgress,
        currentIndex: findNextUnanswered(questions, nextProgress),
        selectedAnswer: null,
        localJudge: null,
        settled: null,
        graded: null,
        submitError: false,
      });
    },
    jumpTo: (index) => {
      const { questions } = get();
      if (index < 0 || index >= questions.length) return;
      set({
        currentIndex: index,
        selectedAnswer: null,
        localJudge: null,
        settled: null,
        graded: null,
        submitError: false,
      });
    },
  };
};
