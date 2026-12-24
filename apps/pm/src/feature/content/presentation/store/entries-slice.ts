/**
 * 内容列表切片(客户端数据持有层):纯状态与读/写编排,
 * store action 调请求层取数写自身(D-02 客户端链)。
 */
import type { StateCreator } from "zustand";

import { requestEntryList } from "@/feature/content/requests";
import type { EntryView } from "@/feature/content/validation";

import type { MergeState } from "./types";

export type EntriesSlice = {
  entries: EntryView[];
  loading: boolean;
  errorMessage: string | null;
  loadEntries: (dir?: string) => Promise<void>;
  clearError: () => void;
};

export const createEntriesSlice: StateCreator<
  MergeState,
  [],
  [],
  EntriesSlice
> = (set) => ({
  entries: [],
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
  clearError: () => set({ errorMessage: null }),
});
