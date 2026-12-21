/** 课堂代码 store:纯状态与读/写编排,Slices Pattern 按职责拆入本目录,本文件为类型与 creator 组合入口。 */
import { create } from "zustand";

import { createAiSyncSlice } from "./ai-sync-slice";
import { createCodeSlice } from "./code-slice";
import { createRunSlice } from "./run-slice";
import { createSaveSlice } from "./save-slice";
import type { ClassroomState } from "./types";

export type {
  ClassroomSaveError,
  CreateCodeOutcome,
  InteractiveInputOutcome,
} from "./types";

// zustand 官方 推荐写法，后续中间平滑升级
export const useClassroomStore = create<ClassroomState>()((...args) => ({
  ...createCodeSlice(...args),
  ...createSaveSlice(...args),
  ...createRunSlice(...args),
  ...createAiSyncSlice(...args),
}));
