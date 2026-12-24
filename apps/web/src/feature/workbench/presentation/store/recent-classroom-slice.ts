import type { StateCreator } from "zustand";

import { fetchClassroomCodes } from "@/feature/classroom/requests";
import type { RecentClassroomLoadSlice, WorkbenchState } from "./types";

/** 最近课堂卡切片:最近课堂卡读域与装载编排。 */
export const createRecentClassroomSlice: StateCreator<
  WorkbenchState,
  [],
  [],
  RecentClassroomLoadSlice
> = (set, get) => {
  let recentClassroomLoadSeq = 0;

  return {
    recentClassroom: { status: "loading", codeName: null, language: null },
    loadRecentClassroom: async () => {
      const seq = ++recentClassroomLoadSeq;
      set({ recentClassroom: { ...get().recentClassroom, status: "loading" } });
      const result = await fetchClassroomCodes();
      if (seq !== recentClassroomLoadSeq) return;
      if (!result.ok) {
        set({
          recentClassroom: { status: "error", codeName: null, language: null },
        });
        return;
      }
      const { items, lastOpenedCodeId } = result.data;
      const target =
        items.find((item) => item.id === lastOpenedCodeId) ?? items[0];
      set({
        recentClassroom: {
          status: "ready",
          codeName: target?.name ?? null,
          language: target?.language ?? null,
        },
      });
    },
  };
};
