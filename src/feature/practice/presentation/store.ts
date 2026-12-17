/**
 * 练习业务数据客户端持有层:纯状态、收窄迁移函数与读/写编排;编排 action
 * 调用统一接口客户端端点词汇(practice/requests 与题库 bank/requests 复用
 * 读面)发起请求,竞态守卫、失败落态判别与写后失效内化本文件,本 store 是
 * 自身状态的唯一写手,组件只订阅读取。
 * 判定呈现为两段式:本地即时判定(localJudge,设计 D-07 零等待)先行呈现,
 * 服务端复核落定后清本地态;判定未返回时 submitError 落态、所选保留
 * (BR-05/AC-5),可原样重试。
 */
import { create } from "zustand";

import { fetchBankQuestions } from "@/feature/bank/requests";
import {
  fetchPracticeProgress,
  skipPracticeQuestion,
  startPractice as startPracticeRequest,
  submitPracticeAnswer,
} from "@/feature/practice/requests";
import type { PracticeJudgeResult } from "@/feature/practice/validation";
import type { PracticeProgressView } from "@/feature/practice/validation";
import type { BankQuestionView } from "@/feature/bank/validation";

/** 练习范围锚点(科目+章节),与题库域 scope 同形。 */
export type PracticeScope = { subject: string; chapter: string };

type PracticeState = {
  scope: PracticeScope | null;
  /** 该章客观题(选择/判断,入库序;简答题不进练习,BR-02)。 */
  questions: BankQuestionView[];
  progress: PracticeProgressView | null;
  /** 当前呈现题索引(下一未答;编排落定)。 */
  currentIndex: number | null;
  /** 本轮内暂存所选(提交落定后随题锁定)。 */
  selectedAnswer: string | null;
  /** 本地即时判定(未落定呈现,服务端回执后清除)。 */
  localJudge: PracticeJudgeResult | null;
  /** 服务端判定回执(落定态,驱动锁定与反馈)。 */
  settled: {
    questionId: string;
    result: PracticeJudgeResult;
    correctAnswer: string;
  } | null;
  pending: boolean;
  /** 判定未正常返回(可重试,BR-05);所选保留在 selectedAnswer。 */
  submitError: boolean;
  loadError: boolean;
  /** 装载练习范围:题库章节题目(复用读面)与本人进度并行取数,定位
   *  下一未答题。 */
  loadScope: (subject: string, chapter: string) => Promise<void>;
  /** 开始练习:开/续/重置进度行,成功后刷新读域。 */
  beginPractice: () => Promise<void>;
  /** 本轮内暂存所选(纯本地态,提交前可改选)。 */
  selectAnswer: (answer: string) => void;
  /** 提交作答:本地即时判定先行呈现,服务端复核落定;失败落 submitError。 */
  submitAnswer: () => Promise<void>;
  /** 判定未返回后的原样重试(同提交,不清所选,BR-05)。 */
  retrySubmit: () => Promise<void>;
  /** 跳过当前题(不判定不记录),跳转下一未答。 */
  skipCurrent: () => Promise<void>;
  /** 导航跳转(纯本地态,清提交暂存)。 */
  jumpTo: (index: number) => void;
};

export const usePracticeStore = create<PracticeState>()((set, get) => ({
  scope: null,
  questions: [],
  progress: null,
  currentIndex: null,
  selectedAnswer: null,
  localJudge: null,
  settled: null,
  pending: false,
  submitError: false,
  loadError: false,
  loadScope: async (subject, chapter) => {
    // TODO(plan_and_implement): 并行 fetchBankQuestions + fetchPracticeProgress,
    // 过滤客观题(BR-02)、竞态守卫、失败落态,定位下一未答索引
    void subject;
    void chapter;
    throw new Error("NOT_IMPLEMENTED");
  },
  beginPractice: async () => {
    // TODO(plan_and_implement): startPractice 请求,成功写进度并刷新读域,
    // 空章错误码交由调用侧空态指引
    throw new Error("NOT_IMPLEMENTED");
  },
  selectAnswer: (answer) => {
    set({ selectedAnswer: answer, localJudge: null, submitError: false });
  },
  submitAnswer: async () => {
    // TODO(plan_and_implement): 本地即时判定呈现(D-07)→ submitPracticeAnswer
    // 落定(服务端结果为准);失败保留所选落 submitError(BR-05)
    const { scope, currentIndex, selectedAnswer } = get();
    void scope;
    void currentIndex;
    void selectedAnswer;
    throw new Error("NOT_IMPLEMENTED");
  },
  retrySubmit: async () => {
    // TODO(plan_and_implement): 同 submitAnswer 编排,不清所选(BR-05)
    throw new Error("NOT_IMPLEMENTED");
  },
  skipCurrent: async () => {
    // TODO(plan_and_implement): skipPracticeQuestion 后乐观更新 skipped 并
    // 跳转下一未答
    throw new Error("NOT_IMPLEMENTED");
  },
  jumpTo: (index) => {
    const { questions } = get();
    if (index < 0 || index >= questions.length) return;
    set({
      currentIndex: index,
      selectedAnswer: null,
      localJudge: null,
      settled: null,
      submitError: false,
    });
  },
}));
