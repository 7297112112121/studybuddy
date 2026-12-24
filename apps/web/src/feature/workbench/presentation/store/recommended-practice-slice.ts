import type { StateCreator } from "zustand";

import { fetchRecommendedPractice } from "@/feature/bank/requests";
import type { RecommendedPracticeLoadSlice, WorkbenchState } from "./types";

/** 推荐练习卡切片:推荐练习卡读域与装载编排。 */
export const createRecommendedPracticeSlice: StateCreator<
  WorkbenchState,
  [],
  [],
  RecommendedPracticeLoadSlice
> = (set, get) => {
  let recommendedPracticeLoadSeq = 0;

  return {
    recommendedPractice: { status: "loading", recommendation: null },
    loadRecommendedPractice: async () => {
      const seq = ++recommendedPracticeLoadSeq;
      set({
        recommendedPractice: {
          ...get().recommendedPractice,
          status: "loading",
        },
      });
      const result = await fetchRecommendedPractice();
      if (seq !== recommendedPracticeLoadSeq) return;
      if (result.ok) {
        set({
          recommendedPractice: { status: "ready", recommendation: result.data },
        });
      } else {
        set({
          recommendedPractice: { status: "error", recommendation: null },
        });
      }
    },
  };
};
