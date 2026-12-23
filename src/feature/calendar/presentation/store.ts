/**
 * 日历业务数据客户端持有层:纯状态、收窄迁移函数与读/写编排;编排 action
 * 调用统一接口客户端端点词汇(calendar)发起请求,竞态守卫、失败落态
 * 判别与写后失效内化本文件,本 store 是自身状态的唯一写手,组件只订阅读取。
 * fetch reject 已由统一接口客户端契约切面(contract)归一进契约码,编排内
 * 无异常分支。
 */
import { create } from "zustand";

import {
  createCalendarEntry,
  createTimetableCourse as createTimetableCourseRequest,
  deleteCalendarEntry,
  deleteTimetableCourse as deleteTimetableCourseRequest,
  fetchCalendarEntries,
  fetchTimetableOccurrences,
  updateCalendarEntry,
  updateTimetableCourse as updateTimetableCourseRequest,
  uploadTimetablePdf as uploadTimetablePdfRequest,
} from "@/feature/calendar/requests";
import { mergeCalendarItems } from "@/feature/calendar/domain/timetable";
import { API_ERROR, type ApiResult } from "@/config/error";
import type {
  CalendarDisplayItem,
  CalendarEntryInput,
  TimetableCourseInput,
  TimetableCourseUpdateInput,
  TimetablePdfUploadInput,
} from "@/feature/calendar/validation";

/** 读域竞态守卫:单调序号,响应落库前校验仍为最新发起,过期响应整体丢弃
    (快速翻周时前序响应后到不得覆盖新读域)。两读域独立计数。 */
let navigationLoadSeq = 0;
let todayLoadSeq = 0;

type CalendarState = {
  entries: CalendarDisplayItem[];
  /** 今日读域:今天所在周条目,独立于导航读域(今日日程常驻的数据源)。 */
  todayEntries: CalendarDisplayItem[];
  /** 今日读域锚点(周一):发起时记录,写后失效据此重取。 */
  todayScope: string | null;
  /** 导航读域技术失败态:失败呈现与重试的依据;未授权(UNAUTHORIZED)不落本态,由失败分支策略跳登录。 */
  loadError: boolean;
  /** 导航读域锚点(周一):null 即尚未装载。 */
  scope: string | null;
  /** 导航读域发起落定:记录锚点并清失败态。 */
  applyNavigationLoad: (scope: string) => void;
  /** 导航读域结果落定:条目与技术失败态整段写入,判别在编排侧完成。 */
  applyNavigationResult: (
    entries: CalendarDisplayItem[],
    loadError: boolean,
  ) => void;
  /** 今日读域发起落定:记录锚点。 */
  applyTodayLoad: (todayScope: string) => void;
  /** 今日读域结果落定:条目写入,今日域无失败态。 */
  applyTodayEntries: (entries: CalendarDisplayItem[]) => void;
  /** 加载导航读域条目(周锚),替换既有 entries;返回新鲜契约结果(null 即过期丢弃),失败分支由调用侧经客户端失败分支策略(contract)分派。 */
  load: (weekStart: string) => Promise<ApiResult<CalendarDisplayItem[]> | null>;
  /** 加载今日读域条目(今天所在周,weekStart 由调用方锚定),替换 todayEntries。失败静默空:鉴权/技术异常由导航读域同一通道呈报,今日面板不为次要读域另设错误态。 */
  loadToday: (weekStart: string) => Promise<void>;
  /** 写路径:新增条目,统一走契约结果(ApiResult)返回(fieldErrors 供表单定位),成功后写后失效。 */
  createEntry: (input: CalendarEntryInput) => Promise<ApiResult>;
  /** 写路径:更新指定条目,成功后写后失效。 */
  updateEntry: (
    entryId: string,
    input: CalendarEntryInput,
  ) => Promise<ApiResult>;
  /** 写路径:删除指定条目,成功后写后失效。 */
  deleteEntry: (entryId: string) => Promise<ApiResult>;
  /** 写路径(AXY-63):手动创建课程,成功后写后失效(双读域重取)。 */
  createTimetableCourse: (input: TimetableCourseInput) => Promise<ApiResult>;
  /** 写路径(AXY-63):上传 PDF 课表直接生成,成功后写后失效。 */
  importTimetablePdf: (input: TimetablePdfUploadInput) => Promise<ApiResult>;
  /** 写路径(AXY-63):整门更新课程,成功后写后失效。 */
  updateTimetableCourse: (
    courseId: string,
    input: TimetableCourseUpdateInput,
  ) => Promise<ApiResult>;
  /** 写路径(AXY-63):整门删除课程,成功后写后失效。 */
  deleteTimetableCourse: (courseId: string) => Promise<ApiResult>;
  /** 按当前读域重取(写后失效编排之外的显式重同步,如未找到(NOT_FOUND)静默刷新)。 */
  resync: () => Promise<void>;
  /** 跨模块失效入口:日程变更事件消费方(chat 侧)调用,导航读域与今日
   *  读域并行重取(各有锚点才取,与写后失效同口径);整域重取天然幂等。 */
  invalidateAll: () => Promise<void>;
};

export const useCalendarStore = create<CalendarState>()((set, get) => ({
  entries: [],
  todayEntries: [],
  todayScope: null,
  loadError: false,
  scope: null,
  applyNavigationLoad: (scope) => set({ scope, loadError: false }),
  applyNavigationResult: (entries, loadError) => set({ entries, loadError }),
  applyTodayLoad: (todayScope) => set({ todayScope }),
  applyTodayEntries: (entries) => set({ todayEntries: entries }),
  load: async (weekStart) => {
    const seq = ++navigationLoadSeq;
    get().applyNavigationLoad(weekStart);
    const [entriesResult, occurrencesResult] = await Promise.all([
      fetchCalendarEntries(weekStart),
      fetchTimetableOccurrences(weekStart),
    ]);
    if (seq !== navigationLoadSeq) return null;
    const applyFailure = (error: string): void => {
      // 未授权跳登录由调用侧经失败分支策略分派,此处不落技术失败态
      get().applyNavigationResult([], error !== API_ERROR.UNAUTHORIZED);
    };
    if (!entriesResult.ok) {
      applyFailure(entriesResult.error);
      return entriesResult;
    }
    if (!occurrencesResult.ok) {
      applyFailure(occurrencesResult.error);
      return occurrencesResult as ApiResult<CalendarDisplayItem[]>;
    }
    const merged = mergeCalendarItems(
      entriesResult.data,
      occurrencesResult.data,
    );
    get().applyNavigationResult(merged, false);
    return { ok: true, data: merged };
  },
  loadToday: async (weekStart) => {
    const seq = ++todayLoadSeq;
    get().applyTodayLoad(weekStart);
    const [entriesResult, occurrencesResult] = await Promise.all([
      fetchCalendarEntries(weekStart),
      fetchTimetableOccurrences(weekStart),
    ]);
    if (seq !== todayLoadSeq) return;
    if (entriesResult.ok && occurrencesResult.ok) {
      get().applyTodayEntries(
        mergeCalendarItems(entriesResult.data, occurrencesResult.data),
      );
    } else {
      get().applyTodayEntries([]);
    }
  },
  createEntry: async (input) => {
    const result = await createCalendarEntry(input);
    if (result.ok) await refreshAfterWrite();
    return result;
  },
  updateEntry: async (entryId, input) => {
    const result = await updateCalendarEntry(entryId, input);
    if (result.ok) await refreshAfterWrite();
    return result;
  },
  deleteEntry: async (entryId) => {
    const result = await deleteCalendarEntry(entryId);
    if (result.ok) await refreshAfterWrite();
    return result;
  },
  createTimetableCourse: async (input) => {
    const result = await createTimetableCourseRequest(input);
    if (result.ok) await refreshAfterWrite();
    return result;
  },
  importTimetablePdf: async (input) => {
    const result = await uploadTimetablePdfRequest(input);
    if (result.ok) await refreshAfterWrite();
    return result;
  },
  updateTimetableCourse: async (courseId, input) => {
    const result = await updateTimetableCourseRequest(courseId, input);
    if (result.ok) await refreshAfterWrite();
    return result;
  },
  deleteTimetableCourse: async (courseId) => {
    const result = await deleteTimetableCourseRequest(courseId);
    if (result.ok) await refreshAfterWrite();
    return result;
  },
  resync: async () => {
    const scope = get().scope;
    if (scope !== null) await get().load(scope);
  },
  invalidateAll: async () => {
    await refreshAfterWrite();
  },
}));

/** 写后失效编排:导航读域与今日读域并行重取(各自有锚点才取)。
    导航域即今天所在周时两读域同 URL,双请求为读域单一形状的代价。 */
function refreshAfterWrite(): Promise<unknown> {
  const { scope, todayScope, load, loadToday } = useCalendarStore.getState();
  return Promise.all([
    scope !== null ? load(scope) : Promise.resolve(),
    todayScope !== null ? loadToday(todayScope) : Promise.resolve(),
  ]);
}
