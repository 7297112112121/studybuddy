import type { StateCreator } from "zustand";

import {
  fetchWorkbenchLayout,
  saveWorkbenchLayout,
} from "@/feature/workbench/requests";
import type { WorkbenchCardType } from "@/feature/workbench/validation";
import type { LayoutSlice, WorkbenchState } from "./types";

/** 布局切片:布局装载、卡片增删移动与保存单飞编排。 */
export const createLayoutSlice: StateCreator<
  WorkbenchState,
  [],
  [],
  LayoutSlice
> = (set, get) => {
  let layoutLoadSeq = 0;
  let savingPromise: Promise<void> | null = null;
  let pendingCards: WorkbenchCardType[] | null = null;

  /** 保存单飞循环:请求在途时只保留最新快照,在途完成后补发,防旧响应后到覆盖。 */
  async function saveLoop(first: WorkbenchCardType[]): Promise<void> {
    let snapshot: WorkbenchCardType[] | null = first;
    set({ saving: true });
    while (snapshot !== null) {
      pendingCards = null;
      const result = await saveWorkbenchLayout({ cards: snapshot });
      set({ saveError: !result.ok });
      snapshot = pendingCards;
    }
    set({ saving: false });
  }

  /** 布局持久化编排:单飞串行 + 合并最新快照。 */
  async function persistLayout(next: WorkbenchCardType[]): Promise<void> {
    if (savingPromise !== null) {
      pendingCards = next;
      await savingPromise;
      return;
    }
    savingPromise = saveLoop(next).finally(() => {
      savingPromise = null;
    });
    await savingPromise;
  }

  return {
    cards: null,
    layoutLoading: false,
    layoutError: false,
    saving: false,
    saveError: false,
    hydrateLayout: async () => {
      const seq = ++layoutLoadSeq;
      set({ layoutLoading: true, layoutError: false });
      const result = await fetchWorkbenchLayout();
      if (seq !== layoutLoadSeq) return;
      if (result.ok) {
        set({
          cards: result.data.cards,
          layoutLoading: false,
          layoutError: false,
        });
      } else {
        set({ layoutLoading: false, layoutError: true });
      }
    },
    addCard: async (type) => {
      const current = get().cards ?? [];
      if (current.includes(type)) return;
      const next = [...current, type];
      set({ cards: next });
      await persistLayout(next);
    },
    removeCard: async (type) => {
      const current = get().cards ?? [];
      if (!current.includes(type)) return;
      const next = current.filter((card) => card !== type);
      set({ cards: next });
      await persistLayout(next);
    },
    moveCard: async (type, direction) => {
      const current = get().cards ?? [];
      const index = current.indexOf(type);
      if (index < 0) return;
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= current.length) return;
      const next = [...current];
      const moved = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = moved;
      set({ cards: next });
      await persistLayout(next);
    },
    retrySave: async () => {
      await persistLayout(get().cards ?? []);
    },
  };
};
