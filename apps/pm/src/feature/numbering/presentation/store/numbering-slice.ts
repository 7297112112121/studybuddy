/**
 * 编号管理切片(客户端数据持有层):纯状态与读编排,
 * store action 调请求层取数写自身(对齐 content 域形态)。
 */
import type { StateCreator } from "zustand";

import {
  requestIssuedNumberList,
  requestNumberingTypeList,
} from "../../requests";
import type { IssuedNumberView, NumberingTypeView } from "../../validation";

import type { MergeState } from "./types";

export type NumberingSlice = {
  types: NumberingTypeView[];
  /** 选中类型的占用编号(AC-4) */
  issued: IssuedNumberView[];
  selectedTypeId: string | null;
  loading: boolean;
  errorMessage: string | null;
  loadTypes: () => Promise<void>;
  /** 选中类型并加载其占用列表 */
  selectType: (typeId: string) => Promise<void>;
  clearError: () => void;
};

export const createNumberingSlice: StateCreator<
  MergeState,
  [],
  [],
  NumberingSlice
> = (set) => ({
  types: [],
  issued: [],
  selectedTypeId: null,
  loading: false,
  errorMessage: null,
  loadTypes: async () => {
    set({ loading: true, errorMessage: null });
    try {
      const types = await requestNumberingTypeList();
      set({ types, loading: false });
    } catch (error) {
      set({
        errorMessage: error instanceof Error ? error.message : String(error),
        loading: false,
      });
    }
  },
  selectType: async (typeId) => {
    set({ selectedTypeId: typeId, errorMessage: null });
    try {
      const issued = await requestIssuedNumberList(typeId);
      set({ issued });
    } catch (error) {
      set({
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    }
  },
  clearError: () => set({ errorMessage: null }),
});
