/**
 * 计划业务数据客户端持有层:纯状态与读/写编排;编排 action 调用统一接口
 * 客户端端点词汇(plan)发起请求,竞态守卫、失败落态判别与写后失效内化
 * 本文件,本 store 是自身状态的唯一写手,组件只订阅读取。
 */
import { create } from "zustand";

import type { ApiResult } from "@/config/error";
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
import type {
  PlanCreateInput,
  PlanEntriesView,
  PlanRenameInput,
  PlanView,
} from "@/feature/plan/validation";

/** 读域竞态守卫:单调序号,响应落库前校验仍为最新发起,过期响应整体丢弃。 */
const plansLoadSeq = 0;
const entriesLoadSeq = 0;
const candidatesLoadSeq = 0;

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
  /** 加载名下计划集合,替换 plans 读域。 */
  loadPlans: () => Promise<void>;
  /** 加载指定计划线性视图载荷,替换 planEntries 读域并记录锚点。 */
  load: (planId: string) => Promise<void>;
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
};

export const usePlanStore = create<PlanState>()((set, get) => ({
  plans: null,
  planEntries: null,
  scope: null,
  loadError: false,
  collectCandidates: null,
  collectLoading: false,
  loadPlans: async () => {
    // TODO:读编排落地(竞态守卫 + 失败落态)
    throw new Error("NOT_IMPLEMENTED: loadPlans");
  },
  load: async (planId) => {
    // TODO:读编排落地(竞态守卫 + 失败落态)
    throw new Error(`NOT_IMPLEMENTED: load(${planId})`);
  },
  createPlan: async (_input) => {
    // TODO:写编排落地(成功后重取计划集合)
    throw new Error("NOT_IMPLEMENTED: createPlan");
  },
  renamePlan: async (_planId, _input) => {
    // TODO:写编排落地(成功后重取计划集合与线性视图读域)
    throw new Error("NOT_IMPLEMENTED: renamePlan");
  },
  deletePlan: async (_planId) => {
    // TODO:写编排落地(成功后重取计划集合、清空线性视图读域并联动日历读域失效)
    throw new Error("NOT_IMPLEMENTED: deletePlan");
  },
  collectEntry: async (_planId, _entryId) => {
    // TODO:写编排落地(成功后重取线性视图与收纳候选读域并联动日历读域失效)
    throw new Error("NOT_IMPLEMENTED: collectEntry");
  },
  removePlanEntry: async (_planId, _entryId) => {
    // TODO:写编排落地(成功后重取线性视图读域)
    throw new Error("NOT_IMPLEMENTED: removePlanEntry");
  },
  loadCollectCandidates: async () => {
    // TODO:读编排落地(竞态守卫 + 装载中落态)
    throw new Error("NOT_IMPLEMENTED: loadCollectCandidates");
  },
}));
