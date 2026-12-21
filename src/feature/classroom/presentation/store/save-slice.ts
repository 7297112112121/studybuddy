import type { StateCreator } from "zustand";

import { API_ERROR } from "@/config/error";
import { putClassroomCode } from "@/feature/classroom/requests";
import type { ClassroomState, SaveSlice } from "./types";

/** 编辑/保存切片:内容与语言脏态、静默/手动/离开保存编排。 */
export const createSaveSlice: StateCreator<
  ClassroomState,
  [],
  [],
  SaveSlice
> = (set, get) => {
  /** in-flight 期间有保存请求到达(合并丢弃)标记:完成时据此保留脏标记。 */
  let saveRequestedDuringFlight = false;

  return {
    content: "",
    language: "python",
    dirty: false,
    saving: false,
    lastError: null,

    setContent(content) {
      set({ content, dirty: true, lastError: null });
    },

    async setLanguage(language) {
      const previous = get().language;
      set({ language, lastError: null });
      const ok = await get().saveNow();
      if (!ok) {
        set({ language: previous, lastError: "save", dirty: true });
      }
    },

    async saveNow() {
      const codeId = get().selectedId;
      if (!codeId) {
        return true;
      }
      if (get().saving) {
        saveRequestedDuringFlight = true;
        return false;
      }
      const snapshot = { content: get().content, language: get().language };
      saveRequestedDuringFlight = false;
      set({ saving: true });
      const result = await putClassroomCode(codeId, snapshot);
      set({ saving: false });
      if (!result.ok) {
        const limit =
          result.error === API_ERROR.INVALID_INPUT &&
          "fieldErrors" in result &&
          "content" in result.fieldErrors;
        set({ lastError: limit ? "limit" : "save" });
        return false;
      }
      const current = get();
      if (
        !saveRequestedDuringFlight &&
        current.selectedId === codeId &&
        current.content === snapshot.content &&
        current.language === snapshot.language
      ) {
        set({ dirty: false, lastError: null });
      }
      return true;
    },

    async flushOnLeave() {
      if (!get().dirty) {
        return true;
      }
      return get().saveNow();
    },
  };
};
