/**
 * 工作台业务数据客户端持有层:布局状态、保存失败态与三卡独立数据切片;
 * 读/写编排动作在此落地(详见核心实现设计方案)。组件只订阅读取,本 store
 * 是自身状态的唯一写手。
 */
import { create } from "zustand";

import { fetchRecommendedPractice } from "@/feature/bank/requests";
import type { RecommendedPracticeView } from "@/feature/bank/validation";
import { fetchCalendarEntries } from "@/feature/calendar/requests";
import type { CalendarEntryView } from "@/feature/calendar/validation";
import {
  fetchClassroomCode,
  fetchClassroomCodes,
} from "@/feature/classroom/requests";
import type {
  ClassroomCodeView,
  ClassroomLanguage,
} from "@/feature/classroom/validation";
import {
  fetchWorkbenchLayout,
  saveWorkbenchLayout,
} from "@/feature/workbench/requests";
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
  classroomCode: ClassroomCodeCardSlice;
  recommendedPractice: RecommendedPracticeCardSlice;
  /** 装载布局;失败落 layoutError。 */
  hydrateLayout: () => Promise<void>;
  /** 读取今日安排(今天所在周锚点);失败落 today.error。 */
  loadTodayCard: (weekStart: string) => Promise<void>;
  /** 读取最近课堂(列表 + 上次打开指针);失败落 recentClassroom.error。 */
  loadRecentClassroom: () => Promise<void>;
  /** 读取课堂代码卡片(列表 + 上次打开指针 + 按份内容);失败落 classroomCode.error。 */
  loadClassroomCodeCard: () => Promise<void>;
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

let layoutLoadSeq = 0;
let todayLoadSeq = 0;
let recentClassroomLoadSeq = 0;
let classroomCodeLoadSeq = 0;
let recommendedPracticeLoadSeq = 0;
let savingPromise: Promise<void> | null = null;
let pendingCards: WorkbenchCardType[] | null = null;

export const useWorkbenchStore = create<WorkbenchState>()((set, get) => ({
  cards: null,
  layoutLoading: false,
  layoutError: false,
  saving: false,
  saveError: false,
  today: { status: "loading", entries: [] },
  recentClassroom: { status: "loading", codeName: null, language: null },
  classroomCode: { status: "loading", code: null },
  recommendedPractice: { status: "loading", recommendation: null },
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
  loadTodayCard: async (weekStart) => {
    const seq = ++todayLoadSeq;
    set({ today: { ...get().today, status: "loading" } });
    const result = await fetchCalendarEntries(weekStart);
    if (seq !== todayLoadSeq) return;
    if (result.ok) {
      set({ today: { status: "ready", entries: result.data } });
    } else {
      set({ today: { status: "error", entries: [] } });
    }
  },
  loadRecentClassroom: async () => {
    const seq = ++recentClassroomLoadSeq;
    set({ recentClassroom: { ...get().recentClassroom, status: "loading" } });
    const result = await fetchClassroomCodes();
    if (seq !== recentClassroomLoadSeq) return;
    if (!result.ok) {
      set({
        recentClassroom: { status: "error", codeName: null, language: null },
      });
      return;
    }
    const { items, lastOpenedCodeId } = result.data;
    const target =
      items.find((item) => item.id === lastOpenedCodeId) ?? items[0];
    set({
      recentClassroom: {
        status: "ready",
        codeName: target?.name ?? null,
        language: target?.language ?? null,
      },
    });
  },
  loadClassroomCodeCard: async () => {
    const seq = ++classroomCodeLoadSeq;
    set({ classroomCode: { ...get().classroomCode, status: "loading" } });
    const listResult = await fetchClassroomCodes();
    if (!listResult.ok) {
      if (seq !== classroomCodeLoadSeq) return;
      set({ classroomCode: { status: "error", code: null } });
      return;
    }
    const { items, lastOpenedCodeId } = listResult.data;
    const target =
      items.find((item) => item.id === lastOpenedCodeId) ?? items[0];
    if (!target) {
      if (seq !== classroomCodeLoadSeq) return;
      set({ classroomCode: { status: "ready", code: null } });
      return;
    }
    const codeResult = await fetchClassroomCode(target.id);
    if (seq !== classroomCodeLoadSeq) return;
    if (!codeResult.ok) {
      set({ classroomCode: { status: "error", code: null } });
      return;
    }
    set({ classroomCode: { status: "ready", code: codeResult.data } });
  },
  loadRecommendedPractice: async () => {
    const seq = ++recommendedPracticeLoadSeq;
    set({
      recommendedPractice: {
        ...get().recommendedPractice,
        status: "loading",
      },
    });
    const result = await fetchRecommendedPractice();
    if (seq !== recommendedPracticeLoadSeq) return;
    if (result.ok) {
      set({
        recommendedPractice: { status: "ready", recommendation: result.data },
      });
    } else {
      set({
        recommendedPractice: { status: "error", recommendation: null },
      });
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
}));

/** 保存单飞循环:请求在途时只保留最新快照,在途完成后补发,防旧响应后到覆盖。 */
async function saveLoop(first: WorkbenchCardType[]): Promise<void> {
  let snapshot: WorkbenchCardType[] | null = first;
  useWorkbenchStore.setState({ saving: true });
  while (snapshot !== null) {
    pendingCards = null;
    const result = await saveWorkbenchLayout({ cards: snapshot });
    useWorkbenchStore.setState({ saveError: !result.ok });
    snapshot = pendingCards;
  }
  useWorkbenchStore.setState({ saving: false });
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
