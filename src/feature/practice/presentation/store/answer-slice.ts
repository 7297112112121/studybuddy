import type { StateCreator } from "zustand";

import { judgeObjectiveAnswer } from "@/feature/practice/domain/judging";
import { submitPracticeAnswer } from "@/feature/practice/requests";
import type { PracticeProgressView } from "@/feature/practice/validation";
import type { AnswerSlice, PracticeState } from "./types";

/** 客观题作答与判定切片:暂存所选、本地即时判定与服务端复核编排。 */
export const createAnswerSlice: StateCreator<
  PracticeState,
  [],
  [],
  AnswerSlice
> = (set, get) => ({
  selectedAnswer: null,
  localJudge: null,
  settled: null,
  submitError: false,
  selectAnswer: (answer) => {
    set({ selectedAnswer: answer, localJudge: null, submitError: false });
  },
  submitAnswer: async () => {
    const { scope, questions, progress, currentIndex, selectedAnswer } = get();
    const question =
      currentIndex === null ? undefined : questions[currentIndex];
    if (!scope || !question || selectedAnswer === null) return;
    // 本地即时判定先行呈现(D-07,零等待);服务端回执后清本地态
    set({
      localJudge: judgeObjectiveAnswer(question, selectedAnswer),
      pending: true,
      submitError: false,
    });
    const result = await submitPracticeAnswer({
      subject: scope.subject,
      chapter: scope.chapter,
      questionId: question.id,
      userAnswer: selectedAnswer,
    });
    if (!result.ok) {
      // 失败不落定(BR-05):所选保留,清除本地即时判定落重试态;
      // 进度与错题零变更
      set({ pending: false, submitError: true, localJudge: null });
      return;
    }
    const receipt = result.data;
    const answered = [
      ...(progress?.answered ?? []).filter(
        (item) => item.questionId !== question.id,
      ),
      { questionId: receipt.questionId, result: receipt.result },
    ];
    const nextProgress: PracticeProgressView = {
      status: receipt.status,
      answered,
      skipped: (progress?.skipped ?? []).filter((id) => id !== question.id),
    };
    set({
      pending: false,
      submitError: false,
      localJudge: null,
      settled: {
        questionId: receipt.questionId,
        result: receipt.result,
        correctAnswer: receipt.correctAnswer,
      },
      progress: nextProgress,
    });
  },
  retrySubmit: async () => {
    // 同提交编排,不清所选(BR-05)
    await get().submitAnswer();
  },
});
