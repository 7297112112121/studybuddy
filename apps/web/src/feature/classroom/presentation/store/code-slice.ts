import type { StateCreator } from "zustand";

import { API_ERROR } from "@/config/error";
import {
  createClassroomCode as createClassroomCodeRequest,
  fetchClassroomCode,
  fetchClassroomCodes,
  putLastOpenedCode,
} from "@/feature/classroom/requests";
import type { ClassroomCodeListItem } from "@/feature/classroom/validation";
import type { ClassroomState, CodeSlice } from "./types";

/** 装载/列表/选中切片:hydrate/createCode/selectCode。 */
export const createCodeSlice: StateCreator<
  ClassroomState,
  [],
  [],
  CodeSlice
> = (set, get) => ({
  loaded: false,
  loadError: false,
  codes: [],
  selectedId: null,

  async hydrate(preferredCodeId) {
    const list = await fetchClassroomCodes();
    if (!list.ok) {
      set({ loaded: false, loadError: true });
      return;
    }
    const { items, lastOpenedCodeId } = list.data;
    const preferredId =
      preferredCodeId && items.some((item) => item.id === preferredCodeId)
        ? preferredCodeId
        : null;
    const targetId =
      preferredId ??
      (items.some((item) => item.id === lastOpenedCodeId)
        ? lastOpenedCodeId
        : (items[0]?.id ?? null));
    if (!targetId) {
      set({
        loaded: true,
        loadError: false,
        codes: items,
        selectedId: null,
        content: "",
        language: "python",
        dirty: false,
      });
      return;
    }
    const view = await fetchClassroomCode(targetId);
    if (!view.ok) {
      set({ loaded: false, loadError: true });
      return;
    }
    set({
      loaded: true,
      loadError: false,
      codes: items,
      selectedId: targetId,
      content: view.data.content ?? "",
      language: view.data.language,
      dirty: false,
    });
    if (preferredId) {
      void putLastOpenedCode({ codeId: preferredId });
    }
  },

  async createCode(name) {
    const result = await createClassroomCodeRequest({ name });
    if (!result.ok) {
      if (result.error === "CLASSROOM_CODE_NAME_DUPLICATE") {
        return {
          ok: false,
          fieldErrors: { name: "classroom.error.nameDuplicate" },
        };
      }
      if (result.error === API_ERROR.INVALID_INPUT && "fieldErrors" in result) {
        return { ok: false, fieldErrors: result.fieldErrors };
      }
      return { ok: false, retryable: true };
    }
    const view = result.data;
    const item: ClassroomCodeListItem = {
      id: view.id,
      name: view.name,
      language: view.language,
      updatedAt: view.updatedAt,
    };
    set({ codes: [...get().codes, item] });
    await get().selectCode(view.id);
    return { ok: true };
  },

  async selectCode(codeId) {
    if (!(await get().flushOnLeave())) {
      return false;
    }
    const result = await fetchClassroomCode(codeId);
    if (!result.ok) {
      return false;
    }
    set({
      selectedId: codeId,
      content: result.data.content ?? "",
      language: result.data.language,
      dirty: false,
      lastError: null,
    });
    // 指针写 best-effort:失败静默降级,不影响切换成功
    void putLastOpenedCode({ codeId });
    return true;
  },
});
