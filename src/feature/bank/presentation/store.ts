/**
 * 题库业务数据客户端持有层:纯状态、收窄迁移函数与读/写编排;编排 action
 * 调用统一接口客户端端点词汇(bank/requests)发起请求,竞态守卫、失败落态
 * 判别与写后失效内化本文件,本 store 是自身状态的唯一写手,组件只订阅读取。
 * fetch reject 已由统一接口客户端契约切面(contract)归一进契约码,编排内
 * 无异常分支。
 */
import { create } from "zustand";

import {
  deleteBankQuestion,
  fetchBankQuestions,
  fetchBankTree,
} from "@/feature/bank/requests";
import { API_ERROR, type ApiResult } from "@/config/error";
import type {
  BankQuestionView,
  BankSubjectView,
} from "@/feature/bank/validation";

/** 当前章节读域锚点(科目+章节):写后失效据此重取。 */
export type BankScope = { subject: string; chapter: string };

/** 读域竞态守卫:单调序号,响应落库前校验仍为最新发起,过期响应整体
    丢弃。两读域独立计数。 */
let treeLoadSeq = 0;
let questionsLoadSeq = 0;

type BankState = {
  tree: BankSubjectView[];
  questions: BankQuestionView[];
  /** 读域技术失败态:失败呈现与重试的依据;未授权(UNAUTHORIZED)不落
      本态,由失败分支策略跳登录。 */
  loadError: boolean;
  /** 章节读域锚点:null 即尚未装载。 */
  scope: BankScope | null;
  /** 拉取分组索引,整段替换 tree;失败落态判别在编排内完成。 */
  loadTree: () => Promise<void>;
  /** 按科目/章节拉取题目,记录锚点并替换 questions。 */
  loadQuestions: (subject: string, chapter: string) => Promise<void>;
  /** 清除单题,成功后按当前锚点重取读域。 */
  removeQuestion: (questionId: string) => Promise<ApiResult>;
  /** 跨模块失效入口:出题变更事件消费方(chat 侧)调用,整域重取(整域
      重取天然幂等)。 */
  invalidateAll: () => Promise<void>;
};

export const useBankStore = create<BankState>()((set) => ({
  tree: [],
  questions: [],
  loadError: false,
  scope: null,
  loadTree: async () => {
    const seq = ++treeLoadSeq;
    const data = await fetchBankTree();
    if (seq !== treeLoadSeq) return;
    if (data.ok) {
      set({ tree: data.data, loadError: false });
    } else if (data.error === API_ERROR.UNAUTHORIZED) {
      // 未授权跳登录由调用侧经失败分支策略分派,此处不落技术失败态
      set({ tree: [], loadError: false });
    } else {
      set({ tree: [], loadError: true });
    }
  },
  loadQuestions: async (subject, chapter) => {
    const seq = ++questionsLoadSeq;
    set({ scope: { subject, chapter } });
    const data = await fetchBankQuestions(subject, chapter);
    if (seq !== questionsLoadSeq) return;
    if (data.ok) {
      set({ questions: data.data, loadError: false });
    } else if (data.error === API_ERROR.UNAUTHORIZED) {
      set({ questions: [], loadError: false });
    } else {
      set({ questions: [], loadError: true });
    }
  },
  removeQuestion: async (questionId) => {
    const result = await deleteBankQuestion(questionId);
    if (result.ok) await refreshAfterWrite();
    return result;
  },
  invalidateAll: async () => {
    await refreshAfterWrite();
  },
}));

/** 写后失效编排:分组索引与当前章节读域并行重取(章节域有锚点才取)。 */
function refreshAfterWrite(): Promise<unknown> {
  const { scope, loadTree, loadQuestions } = useBankStore.getState();
  return Promise.all([
    loadTree(),
    scope !== null
      ? loadQuestions(scope.subject, scope.chapter)
      : Promise.resolve(),
  ]);
}
