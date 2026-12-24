import type { StateCreator } from "zustand";

import { gradeShortAnswer as gradeShortAnswerRequest } from "@/feature/practice/requests";
import type { PracticeProgressView } from "@/feature/practice/validation";
import type { GradingSlice, PracticeState } from "./types";

/** 简答批改切片:AI 批改回执落定与重试编排。 */
export const createGradingSlice: StateCreator<
  PracticeState,
  [],
  [],
  GradingSlice
> = (set, get) => ({
  graded: null,
  submitGrading: async () => {
    const { scope, questions, progress, currentIndex, selectedAnswer } = get();
    const question =
      currentIndex === null ? undefined : questions[currentIndex];
    if (!scope || !question || selectedAnswer === null) return;
    // 批改中占位(C-7):pending 落态,作答保留;零本地判定(判定由服务端 AI 推导)
    set({ pending: true, submitError: false });
    const result = await gradeShortAnswerRequest({
      subject: scope.subject,
      chapter: scope.chapter,
      questionId: question.id,
      answer: selectedAnswer,
    });
    if (!result.ok) {
      // 批改未返回不落定(BR-05):作答保留,落重试态;进度与错题零变更
      set({ pending: false, submitError: true });
      return;
    }
    const receipt = result.data;
    const answered = [
      ...(progress?.answered ?? []).filter(
        (item) => item.questionId !== question.id,
      ),
      {
        questionId: receipt.questionId,
        result: receipt.result,
        points: receipt.points,
      },
    ];
    const nextProgress: PracticeProgressView = {
      status: receipt.status,
      answered,
      skipped: (progress?.skipped ?? []).filter((id) => id !== question.id),
    };
    set({
      pending: false,
      submitError: false,
      graded: {
        questionId: receipt.questionId,
        result: receipt.result,
        points: receipt.points,
      },
      progress: nextProgress,
    });
  },
  retryGrading: async () => {
    // 同提交批改编排,不清作答(BR-05)
    await get().submitGrading();
  },
});
