/**
 * 工作台业务数据客户端持有层:布局状态、保存失败态与三卡独立数据切片;
 * 读/写编排动作在此落地(详见核心实现设计方案)。组件只订阅读取,本 store
 * 是自身状态的唯一写手。
 * Slices Pattern 按职责拆入本目录,本文件为类型与 creator 组合入口。
 */
import { create } from "zustand";

import { createClassroomCodeSlice } from "./classroom-code-slice";
import { createLayoutSlice } from "./layout-slice";
import { createRecentClassroomSlice } from "./recent-classroom-slice";
import { createRecommendedPracticeSlice } from "./recommended-practice-slice";
import { createTodayCardSlice } from "./today-card-slice";
import type { WorkbenchState } from "./types";

export type {
  ClassroomCodeCardSlice,
  RecentClassroomCardSlice,
  RecommendedPracticeCardSlice,
  TodayCardSlice,
} from "./types";

// zustand 官方 推荐写法，后续中间平滑升级
export const useWorkbenchStore = create<WorkbenchState>()((...args) => ({
  ...createLayoutSlice(...args),
  ...createTodayCardSlice(...args),
  ...createRecentClassroomSlice(...args),
  ...createClassroomCodeSlice(...args),
  ...createRecommendedPracticeSlice(...args),
}));
