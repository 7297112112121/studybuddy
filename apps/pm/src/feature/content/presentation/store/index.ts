/** store 组合入口:组合切片,外部导入路径唯一。 */
import { create } from "zustand";

import { createEntriesSlice } from "./entries-slice";
import type { MergeState } from "./types";

export const useContentStore = create<MergeState>()((...args) => ({
  ...createEntriesSlice(...args),
}));

export type { MergeState };
