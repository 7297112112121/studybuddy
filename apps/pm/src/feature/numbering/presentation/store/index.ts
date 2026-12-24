/** store 组合入口:组合切片,外部导入路径唯一(对齐 content 域形态)。 */
import { create } from "zustand";

import { createNumberingSlice } from "./numbering-slice";
import type { MergeState } from "./types";

export const useNumberingStore = create<MergeState>()((...args) => ({
  ...createNumberingSlice(...args),
}));

export type { MergeState };
