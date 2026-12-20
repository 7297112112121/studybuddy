/**
 * 工作台业务数据客户端持有层:布局状态、保存失败态与三卡独立数据切片;
 * 读/写编排动作壳在此定型,实现归 plan_and_implement(详见核心实现设计方案)。
 * 组件只订阅读取,本 store 是自身状态的唯一写手。
 */
import { create } from "zustand";

import type { RecommendedPracticeView } from "@/feature/bank/validation";
import type { CalendarEntryView } from "@/feature/calendar/validation";
import type { ClassroomLanguage } from "@/feature/classroom/validation";
import type { WorkbenchCardType } from "@/feature/workbench/validation";
import type { WorkbenchCardStatus } from "@/feature/workbench/presentation/components/contracts";

/** 今日安排卡片切片:周读域条目(当天派生在组合层)。 */
export type TodayCardSlice = {
  status: WorkbenchCardStatus;
  entries: CalendarEntryView[];
};

/** 最近课堂卡片切片:上次打开代码的名称与语言。 */
export type RecentClassroomCardSlice = {
  status: WorkbenchCardStatus;
  codeName: string | null;
  language: ClassroomLanguage | null;
};

/** 推荐练习卡片切片:推荐的科目与章节。 */
export type RecommendedPracticeCardSlice = {
  status: WorkbenchCardStatus;
  recommendation: RecommendedPracticeView | null;
};

type WorkbenchState = {
  /** 当前摆放;null 即尚未装载(默认态由服务端派生)。 */
  cards: WorkbenchCardType[] | null;
  /** 布局读取中。 */
  layoutLoading: boolean;
  /** 布局读取失败(整屏失败态)。 */
  layoutError: boolean;
  /** 保存请求在途。 */
  saving: boolean;
  /** 最近一次保存失败(保留本地布局,可重试)。 */
  saveError: boolean;
  today: TodayCardSlice;
  recentClassroom: RecentClassroomCardSlice;
  recommendedPractice: RecommendedPracticeCardSlice;
  /** 装载布局;失败落 layoutError。 */
  hydrateLayout: () => Promise<void>;
  /** 读取今日安排(今天所在周锚点);失败落 today.error。 */
  loadTodayCard: (weekStart: string) => Promise<void>;
  /** 读取最近课堂(列表 + 上次打开指针);失败落 recentClassroom.error。 */
  loadRecentClassroom: () => Promise<void>;
  /** 读取推荐练习(最近新增题目所在章节);失败落 recommendedPractice.error。 */
  loadRecommendedPractice: () => Promise<void>;
  /** 添加卡片:未在列表则追加末尾并保存;已在列表忽略。 */
  addCard: (type: WorkbenchCardType) => Promise<void>;
  /** 移除卡片:立即移除并保存。 */
  removeCard: (type: WorkbenchCardType) => Promise<void>;
  /** 上移/下移卡片:越界忽略,否则交换并保存。 */
  moveCard: (
    type: WorkbenchCardType,
    direction: "up" | "down",
  ) => Promise<void>;
  /** 重试保存:重发当前本地布局,成功后清 saveError。 */
  retrySave: () => Promise<void>;
};

export const useWorkbenchStore = create<WorkbenchState>()(() => ({
  cards: null,
  layoutLoading: false,
  layoutError: false,
  saving: false,
  saveError: false,
  today: { status: "loading", entries: [] },
  recentClassroom: { status: "loading", codeName: null, language: null },
  recommendedPractice: { status: "loading", recommendation: null },
  // TODO(AXY-55):实现编排主体(plan_and_implement)。
  hydrateLayout: async () => {},
  loadTodayCard: async (weekStart) => {
    void weekStart;
  },
  loadRecentClassroom: async () => {},
  loadRecommendedPractice: async () => {},
  addCard: async (type) => {
    void type;
  },
  removeCard: async (type) => {
    void type;
  },
  moveCard: async (type, direction) => {
    void type;
    void direction;
  },
  retrySave: async () => {},
}));
