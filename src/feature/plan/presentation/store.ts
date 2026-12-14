/**
 * 计划业务数据客户端持有层:纯状态与读/写编排;编排 action 调用统一接口
 * 客户端端点词汇(plan)发起请求,竞态守卫、失败落态判别与写后失效内化
 * 本文件,本 store 是自身状态的唯一写手,组件只订阅读取。
 */
import { create } from "zustand";

import { API_ERROR, type ApiResult } from "@/config/error";
import type { CalendarEntryView } from "@/feature/calendar/validation";
import {
  collectPlanEntry,
  createPlanRequest,
  deletePlanRequest,
  fetchPlanEntries,
  fetchPlans,
  fetchUnplannedEntries,
  removePlanEntryRequest,
  renamePlanRequest,
} from "@/feature/plan/requests";
import { useCalendarStore } from "@/feature/calendar/presentation/store";
import type {
  PlanCreateInput,
  PlanEntriesView,
  PlanRenameInput,
  PlanView,
} from "@/feature/plan/validation";

/** 读域竞态守卫:单调序号,响应落库前校验仍为最新发起,过期响应整体丢弃。 */
let plansLoadSeq = 0;
let entriesLoadSeq = 0;
let candidatesLoadSeq = 0;

type PlanState = {
  /** 名下计划集合读域,null 即尚未装载。 */
  plans: PlanView[] | null;
  /** 当前计划线性视图载荷读域,null 即尚未装载或计划已删除。 */
  planEntries: PlanEntriesView | null;
  /** 线性视图读域锚点(计划 id)。 */
  scope: string | null;
  /** 计划读域技术失败态:失败呈现与重试的依据;未授权(UNAUTHORIZED)不落本态,由失败分支策略跳登录。 */
  loadError: boolean;
  /** 收纳候选读域(本人无计划日程),null 即尚未装载。 */
  collectCandidates: CalendarEntryView[] | null;
  /** 收纳候选装载中。 */
  collectLoading: boolean;
  /** 加载名下计划集合,替换 plans 读域;返回取数结果供跨模块失效编排聚合。 */
  loadPlans: () => Promise<Awaited<ReturnType<typeof fetchPlans>> | undefined>;
  /** 加载指定计划线性视图载荷,替换 planEntries 读域并记录锚点;返回取数结果。 */
  load: (
    planId: string,
  ) => Promise<Awaited<ReturnType<typeof fetchPlanEntries>> | undefined>;
  /** 写路径:新建计划,成功后重取计划集合。 */
  createPlan: (input: PlanCreateInput) => Promise<ApiResult>;
  /** 写路径:重命名计划,成功后重取计划集合与线性视图读域。 */
  renamePlan: (planId: string, input: PlanRenameInput) => Promise<ApiResult>;
  /** 写路径:删除计划,成功后重取计划集合并清空线性视图读域。 */
  deletePlan: (planId: string) => Promise<ApiResult>;
  /** 写路径:收纳无计划日程入计划,成功后重取线性视图与收纳候选读域。 */
  collectEntry: (planId: string, entryId: string) => Promise<ApiResult>;
  /** 写路径:将日程移出计划,成功后重取线性视图读域。 */
  removePlanEntry: (planId: string, entryId: string) => Promise<ApiResult>;
  /** 加载收纳候选读域(本人无计划日程)。 */
  loadCollectCandidates: () => Promise<void>;
  /** 跨模块失效入口(AI 变更事件消费方调用):计划集合恒重取;线性视图
   *  按 scope 锚点取;收纳候选仅已装载时取(AXY-41 同屏即时更新)。 */
  invalidateAll: () => Promise<void>;
};

export const usePlanStore = create<PlanState>()((set, get) => ({
  plans: null,
  planEntries: null,
  scope: null,
  loadError: false,
  collectCandidates: null,
  collectLoading: false,
  loadPlans: async () => {
    const seq = ++plansLoadSeq;
    const data = await fetchPlans();
    if (seq !== plansLoadSeq) return undefined;
    if (data.ok) {
      set({ plans: data.data, loadError: false });
    } else if (data.error !== API_ERROR.UNAUTHORIZED) {
      set({ loadError: true });
    }
    return data;
  },
  load: async (planId) => {
    const seq = ++entriesLoadSeq;
    set({ scope: planId });
    const data = await fetchPlanEntries(planId);
    if (seq !== entriesLoadSeq) return undefined;
    if (data.ok) {
      set({ planEntries: data.data, loadError: false });
    } else if (data.error !== API_ERROR.UNAUTHORIZED) {
      set({ loadError: true });
    }
    return data;
  },
  createPlan: async (input) => {
    const result = await createPlanRequest(input);
    if (result.ok) await get().loadPlans();
    return result;
  },
  renamePlan: async (planId, input) => {
    const result = await renamePlanRequest(planId, input);
    if (result.ok) {
      const scope = get().scope;
      await Promise.all([
        get().loadPlans(),
        scope !== null ? get().load(scope) : Promise.resolve(),
      ]);
    }
    return result;
  },
  deletePlan: async (planId) => {
    const result = await deletePlanRequest(planId);
    if (result.ok) {
      set({ planEntries: null, scope: null });
      await Promise.all([
        get().loadPlans(),
        useCalendarStore.getState().invalidateAll(),
      ]);
    }
    return result;
  },
  collectEntry: async (planId, entryId) => {
    const result = await collectPlanEntry(planId, entryId);
    if (result.ok) {
      await Promise.all([
        get().load(planId),
        get().loadCollectCandidates(),
        useCalendarStore.getState().invalidateAll(),
      ]);
    }
    return result;
  },
  removePlanEntry: async (planId, entryId) => {
    const result = await removePlanEntryRequest(planId, entryId);
    if (result.ok) await get().load(planId);
    return result;
  },
  loadCollectCandidates: async () => {
    const seq = ++candidatesLoadSeq;
    set({ collectLoading: true });
    const data = await fetchUnplannedEntries();
    if (seq !== candidatesLoadSeq) return;
    set({ collectLoading: false });
    if (data.ok) set({ collectCandidates: data.data });
  },
  // 跨模块失效入口(AI 变更事件消费方调用):计划集合恒重取;线性视图
  // 按 scope 锚点取(重取前先做 scope 存在性守卫);收纳候选仅已装载时
  // 取;任一 loadError 承载域(计划集合/线性视图)失败即置真,读域不清
  // 空(并发成功臂不得冲掉失败态,与写路径失效同口径但对外公开)。
  invalidateAll: async () => {
    const state = get();
    const plansResult = await state.loadPlans();
    // scope 存在性守卫(开发者裁定小修正,2026-12-14):AI 删除当前查看
    // 的计划时,事件路径此前仍对已删计划发起 entries 重取(404 缺陷面)。
    // plans 重取后校验锚点仍在集合内,已消失则与写路径 deletePlan 同口
    // 径清空线性视图读域;plans 取失败无法校验,保守按旧锚点取。
    let scope = get().scope;
    if (
      scope !== null &&
      plansResult !== undefined &&
      plansResult.ok &&
      !plansResult.data.some((plan) => plan.id === scope)
    ) {
      set({ planEntries: null, scope: null });
      scope = null;
    }
    const candidatesLoaded = state.collectCandidates !== null;
    const [entriesResult] = await Promise.all([
      scope !== null ? state.load(scope) : Promise.resolve(undefined),
      candidatesLoaded
        ? state.loadCollectCandidates()
        : Promise.resolve(undefined),
    ]);
    const failed = [plansResult, entriesResult].some(
      (result) =>
        result !== undefined &&
        !result.ok &&
        result.error !== API_ERROR.UNAUTHORIZED,
    );
    if (failed) set({ loadError: true });
  },
}));
