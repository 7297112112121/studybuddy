import type { StateCreator } from "zustand";

import { fetchCalendarEntries } from "@/feature/calendar/requests";
import type { TodayCardLoadSlice, WorkbenchState } from "./types";

/** 今日安排卡切片:今日安排卡读域与装载编排。 */
export const createTodayCardSlice: StateCreator<
  WorkbenchState,
  [],
  [],
  TodayCardLoadSlice
> = (set, get) => {
  let todayLoadSeq = 0;

  return {
    today: { status: "loading", entries: [] },
    loadTodayCard: async (weekStart) => {
      const seq = ++todayLoadSeq;
      set({ today: { ...get().today, status: "loading" } });
      const result = await fetchCalendarEntries(weekStart);
      if (seq !== todayLoadSeq) return;
      if (result.ok) {
        set({ today: { status: "ready", entries: result.data } });
      } else {
        set({ today: { status: "error", entries: [] } });
      }
    },
  };
};
