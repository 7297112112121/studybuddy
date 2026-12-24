/**
 * 工作台 store 切片接口:按职责拆分的状态/编排类型与合并类型;各 slice
 * 经 StateCreator<WorkbenchState, [], [], XxxSlice> 组合进 index.ts。
 */
import type { RecommendedPracticeView } from "@/feature/bank/validation";
import type { CalendarEntryView } from "@/feature/calendar/validation";
import type {
  ClassroomCodeView,
  ClassroomLanguage,
} from "@/feature/classroom/validation";
import type { WorkbenchCardStatus } from "@/feature/workbench/presentation/components/contracts";
import type { WorkbenchCardType } from "@/feature/workbench/validation";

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

/** 课堂代码卡片切片:上次打开课堂代码的只读视图(null 即空态)。 */
export type ClassroomCodeCardSlice = {
  status: WorkbenchCardStatus;
  code: ClassroomCodeView | null;
};

/** 推荐练习卡片切片:推荐的科目与章节。 */
export type RecommendedPracticeCardSlice = {
  status: WorkbenchCardStatus;
  recommendation: RecommendedPracticeView | null;
};

/** 布局切片:布局读写与保存编排。 */
export interface LayoutSlice {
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
  /** 装载布局;失败落 layoutError。 */
  hydrateLayout: () => Promise<void>;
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
}

/** 今日安排卡装载切片:今日安排卡读域与装载编排。 */
export interface TodayCardLoadSlice {
  today: TodayCardSlice;
  /** 读取今日安排(今天所在周锚点);失败落 today.error。 */
  loadTodayCard: (weekStart: string) => Promise<void>;
}

/** 最近课堂卡装载切片:最近课堂卡读域与装载编排。 */
export interface RecentClassroomLoadSlice {
  recentClassroom: RecentClassroomCardSlice;
  /** 读取最近课堂(列表 + 上次打开指针);失败落 recentClassroom.error。 */
  loadRecentClassroom: () => Promise<void>;
}

/** 课堂代码卡装载切片:课堂代码卡读域与装载编排。 */
export interface ClassroomCodeLoadSlice {
  classroomCode: ClassroomCodeCardSlice;
  /** 读取课堂代码卡片(列表 + 上次打开指针 + 按份内容);失败落 classroomCode.error。 */
  loadClassroomCodeCard: () => Promise<void>;
}

/** 推荐练习卡装载切片:推荐练习卡读域与装载编排。 */
export interface RecommendedPracticeLoadSlice {
  recommendedPractice: RecommendedPracticeCardSlice;
  /** 读取推荐练习(最近新增题目所在章节);失败落 recommendedPractice.error。 */
  loadRecommendedPractice: () => Promise<void>;
}

/** 合并 store 类型:五切片交叉。 */
export type WorkbenchState = LayoutSlice &
  TodayCardLoadSlice &
  RecentClassroomLoadSlice &
  ClassroomCodeLoadSlice &
  RecommendedPracticeLoadSlice;
