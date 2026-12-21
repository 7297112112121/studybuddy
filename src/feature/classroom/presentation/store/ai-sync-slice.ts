import type { StateCreator } from "zustand";

import {
  fetchClassroomCode,
  fetchClassroomCodes,
} from "@/feature/classroom/requests";
import type { ClassroomState, AiSyncSlice } from "./types";

/** AI 事件同步切片:整域失效、课堂变更事件、对话轮 flush 钩子。 */
export const createAiSyncSlice: StateCreator<
  ClassroomState,
  [],
  [],
  AiSyncSlice
> = (set, get) => ({
  async invalidateAll() {
    // 整域失效(D-12):重取列表与选中份内容,选中份保持;失败静默保持现场
    const list = await fetchClassroomCodes();
    if (!list.ok) {
      return;
    }
    set({ codes: list.data.items, loaded: true, loadError: false });
    const codeId = get().selectedId;
    if (!codeId) {
      return;
    }
    const view = await fetchClassroomCode(codeId);
    if (!view.ok || get().dirty) {
      return;
    }
    set({
      content: view.data.content ?? "",
      language: view.data.language,
      dirty: false,
    });
  },

  async onClassroomChanged(data) {
    const list = await fetchClassroomCodes();
    if (!list.ok) {
      return;
    }
    set({ codes: list.data.items });
    if (data.action === "created") {
      // BR-11:AI 新建成功自动打开,selectCode 内含指针写(best-effort)
      if (list.data.items.some((item) => item.id === data.codeId)) {
        await get().selectCode(data.codeId);
      }
      return;
    }
    if (data.action === "deleted") {
      if (get().selectedId === data.codeId) {
        // U-2-2a:当前打开份被删,回落列表第一份;空态清编辑器
        const fallback = list.data.items[0]?.id ?? null;
        if (fallback) {
          await get().selectCode(fallback);
        } else {
          set({
            selectedId: null,
            content: "",
            language: "python",
            dirty: false,
          });
        }
      }
      return;
    }
    // updated/renamed:选中份即时呈现;dirty 保护不覆盖编辑器(U-2-3a)
    if (get().selectedId === data.codeId && !get().dirty) {
      const view = await fetchClassroomCode(data.codeId);
      if (view.ok) {
        set({
          content: view.data.content ?? "",
          language: view.data.language,
          dirty: false,
        });
      }
    }
  },

  async flushForAiRound() {
    // BR-10/U-2-1a:dirty 时按选中份快照静默保存;失败静默内化(saveNow
    // 保脏落标记),不阻塞对话轮(best-effort,TR-04)
    if (get().dirty) {
      await get().saveNow();
    }
  },
});
