/**
 * 内容列表切片(客户端数据持有层):纯状态与读/写编排,
 * store action 调请求层取数写自身(D-02 客户端链)。
 */
import type { StateCreator } from "zustand";

import {
  requestEntryDetail,
  requestEntryList,
} from "@/feature/content/requests";
import type { EntryFileView, EntryView } from "@/feature/content/validation";

import type { MergeState } from "./types";

export type EntriesSlice = {
  entries: EntryView[];
  /** 条目详情文件列表缓存(entryId → files),树展开时惰性填充(D-02) */
  filesByEntry: Record<string, EntryFileView[]>;
  loading: boolean;
  errorMessage: string | null;
  loadEntries: (dir?: string) => Promise<void>;
  /**
   * 条目详情文件列表惰性加载:缓存命中且未 force 直接返回(D-02),
   * 否则拉 detail 写缓存;失败写入 errorMessage。
   */
  loadEntryDetail: (
    entryId: string,
    options?: { force?: boolean },
  ) => Promise<void>;
  clearError: () => void;
};

export const createEntriesSlice: StateCreator<
  MergeState,
  [],
  [],
  EntriesSlice
> = (set, get) => ({
  entries: [],
  filesByEntry: {},
  loading: false,
  errorMessage: null,
  loadEntries: async (dir) => {
    set({ loading: true, errorMessage: null });
    try {
      const entries = await requestEntryList(dir);
      set({ entries, loading: false });
    } catch (error) {
      set({
        errorMessage: error instanceof Error ? error.message : String(error),
        loading: false,
      });
    }
  },
  loadEntryDetail: async (entryId, options) => {
    const cached = get().filesByEntry[entryId];
    if (cached && !options?.force) {
      return;
    }
    try {
      const detail = await requestEntryDetail(entryId);
      set((state) => ({
        filesByEntry: { ...state.filesByEntry, [entryId]: detail.files },
      }));
    } catch (error) {
      set({
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    }
  },
  clearError: () => set({ errorMessage: null }),
});
