import type { StateCreator } from "zustand";

import {
  fetchClassroomCode,
  fetchClassroomCodes,
} from "@/feature/classroom/requests";
import type { ClassroomCodeLoadSlice, WorkbenchState } from "./types";

/** 课堂代码卡切片:课堂代码卡读域与装载编排。 */
export const createClassroomCodeSlice: StateCreator<
  WorkbenchState,
  [],
  [],
  ClassroomCodeLoadSlice
> = (set, get) => {
  let classroomCodeLoadSeq = 0;

  return {
    classroomCode: { status: "loading", code: null },
    loadClassroomCodeCard: async () => {
      const seq = ++classroomCodeLoadSeq;
      set({ classroomCode: { ...get().classroomCode, status: "loading" } });
      const listResult = await fetchClassroomCodes();
      if (!listResult.ok) {
        if (seq !== classroomCodeLoadSeq) return;
        set({ classroomCode: { status: "error", code: null } });
        return;
      }
      const { items, lastOpenedCodeId } = listResult.data;
      const target =
        items.find((item) => item.id === lastOpenedCodeId) ?? items[0];
      if (!target) {
        if (seq !== classroomCodeLoadSeq) return;
        set({ classroomCode: { status: "ready", code: null } });
        return;
      }
      const codeResult = await fetchClassroomCode(target.id);
      if (seq !== classroomCodeLoadSeq) return;
      if (!codeResult.ok) {
        set({ classroomCode: { status: "error", code: null } });
        return;
      }
      set({ classroomCode: { status: "ready", code: codeResult.data } });
    },
  };
};
