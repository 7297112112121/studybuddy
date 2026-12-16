/**
 * 题库业务数据客户端持有层:纯状态与读/写编排;本 store 是自身状态的唯一
 * 写手,组件只订阅读取。空壳——编排签名定型(竞态守卫、失败落态、写后
 * 失效内化本文件),实现归编码阶段(先红后绿)。
 */
import { create } from "zustand";

import type {
  BankQuestionView,
  BankSubjectView,
} from "@/feature/bank/validation";

/** 当前章节读域锚点(科目+章节):写后失效据此重取。 */
export type BankScope = { subject: string; chapter: string };

type BankState = {
  tree: BankSubjectView[];
  questions: BankQuestionView[];
  /** 章节读域技术失败态:失败呈现与重试的依据;未授权不落本态。 */
  loadError: boolean;
  /** 章节读域锚点:null 即尚未装载。 */
  scope: BankScope | null;
  /** 拉取分组索引,整段替换 tree。 */
  loadTree: () => Promise<void>;
  /** 按科目/章节拉取题目,记录锚点并替换 questions。 */
  loadQuestions: (subject: string, chapter: string) => Promise<void>;
  /** 清除单题,成功后重取当前读域。 */
  removeQuestion: (questionId: string) => Promise<void>;
  /** 跨模块失效入口:出题变更事件消费方(chat 侧)调用,整域重取。 */
  invalidateAll: () => Promise<void>;
};

export const useBankStore = create<BankState>()(() => ({
  tree: [],
  questions: [],
  loadError: false,
  scope: null,
  loadTree: async () => {
    // TODO: fetchBankTree → 落态 tree;竞态守卫与失败落态同日历 store 口径
  },
  loadQuestions: async () => {
    // TODO: fetchBankQuestions → 落定 scope 与 questions;过期响应丢弃
  },
  removeQuestion: async () => {
    // TODO: deleteBankQuestion → 成功后按当前锚点重取
  },
  invalidateAll: async () => {
    // TODO: tree 与当前章节读域并行重取(各有必要才取),整域重取幂等
  },
}));
