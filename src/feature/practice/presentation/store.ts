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
import { judgeObjectiveAnswer } from "@/feature/practice/domain/judging";
import {
  fetchPracticeProgress,
  gradeShortAnswer as gradeShortAnswerRequest,
  skipPracticeQuestion,
  startPractice as startPracticeRequest,
  submitPracticeAnswer,
} from "@/feature/practice/requests";
import type { GradingPointView } from "@/feature/practice/validation";
import type { PracticeGradingResult } from "@/feature/practice/validation";
import type { PracticeJudgeResult } from "@/feature/practice/validation";
import type { PracticeProgressView } from "@/feature/practice/validation";
import type { BankQuestionView } from "@/feature/bank/validation";

/** 练习范围锚点(科目+章节),与题库域 scope 同形。 */
export type PracticeScope = { subject: string; chapter: string };

/** 装载序号(竞态守卫:仅最新一次装载可写状态,过期回执丢弃)。 */
let loadScopeSeq = 0;

/** 作用:定位下一未答题目索引(已答与已跳过均不算待答,BR-10);全部
 *  处理完毕返回 null(完成态由 progress.status 承载)。 */
function findNextUnanswered(
  questions: BankQuestionView[],
  progress: PracticeProgressView | null,
): number | null {
  const handled = new Set([
    ...(progress?.answered ?? []).map((item) => item.questionId),
    ...(progress?.skipped ?? []),
  ]);
  const index = questions.findIndex((question) => !handled.has(question.id));
  return index === -1 ? null : index;
}

type PracticeState = {
  scope: PracticeScope | null;
  /** 该章题目(全题型,入库序;简答题以批改判定计入,AXY-46 BR-02)。 */
  questions: BankQuestionView[];
  progress: PracticeProgressView | null;
  /** 当前呈现题索引(下一未答;编排落定)。 */
  currentIndex: number | null;
  /** 本轮内暂存所选(提交落定后随题锁定)。 */
  selectedAnswer: string | null;
  /** 本地即时判定(未落定呈现,服务端回执后清除)。 */
  localJudge: PracticeJudgeResult | null;
  /** 服务端判定回执(落定态,驱动锁定与反馈;客观题)。 */
  settled: {
    questionId: string;
    result: PracticeJudgeResult;
    correctAnswer: string;
  } | null;
  /** 服务端批改回执(落定态,主观题:三值判定+逐点点评,AC-3 回显)。 */
  graded: {
    questionId: string;
    result: PracticeGradingResult;
    points: GradingPointView[];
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
  /** 提交简答批改(AXY-46):AI 批改回执经三值推导单事务落定,失败不落定
   *  (submitError,作答保留可重试,BR-05);回执落 graded。
   *  TODO(AXY-46):实现编排主体(plan_and_implement)。 */
  submitGrading: () => Promise<void>;
  /** 批改未返回后的原样重试(同提交批改,不清作答,BR-05)。
   *  TODO(AXY-46):实现重试编排(plan_and_implement)。 */
  retryGrading: () => Promise<void>;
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
  graded: null,
  pending: false,
  submitError: false,
  loadError: false,
  loadScope: async (subject, chapter) => {
    const seq = ++loadScopeSeq;
    set({ loadError: false });
    const [bankResult, progressResult] = await Promise.all([
      fetchBankQuestions(subject, chapter),
      fetchPracticeProgress(subject, chapter),
    ]);
    if (seq !== loadScopeSeq) return;
    if (!bankResult.ok || !progressResult.ok) {
      set({ loadError: true });
      return;
    }
    // 全题型入库序(AXY-46 BR-02:简答题以批改判定计入轮次)
    const questions = bankResult.data;
    const progress = progressResult.data;
    set({
      scope: { subject, chapter },
      questions,
      progress,
      currentIndex: findNextUnanswered(questions, progress),
    });
  },
  beginPractice: async () => {
    const { scope, questions } = get();
    if (!scope) return;
    const result = await startPracticeRequest(scope);
    if (!result.ok) return;
    // 空章错误码交由调用侧空态指引;成功即写进度并定位下一未答
    const progress = result.data;
    set({
      progress,
      currentIndex: findNextUnanswered(questions, progress),
    });
  },
  selectAnswer: (answer) => {
    set({ selectedAnswer: answer, localJudge: null, submitError: false });
  },
  submitAnswer: async () => {
    const { scope, questions, progress, currentIndex, selectedAnswer } = get();
    const question =
      currentIndex === null ? undefined : questions[currentIndex];
    if (!scope || !question || selectedAnswer === null) return;
    // 本地即时判定先行呈现(D-07,零等待);服务端回执后清本地态
    set({
      localJudge: judgeObjectiveAnswer(question, selectedAnswer),
      pending: true,
      submitError: false,
    });
    const result = await submitPracticeAnswer({
      subject: scope.subject,
      chapter: scope.chapter,
      questionId: question.id,
      userAnswer: selectedAnswer,
    });
    if (!result.ok) {
      // 失败不落定(BR-05):所选保留,清除本地即时判定落重试态;
      // 进度与错题零变更
      set({ pending: false, submitError: true, localJudge: null });
      return;
    }
    const receipt = result.data;
    const answered = [
      ...(progress?.answered ?? []).filter(
        (item) => item.questionId !== question.id,
      ),
      { questionId: receipt.questionId, result: receipt.result },
    ];
    const nextProgress: PracticeProgressView = {
      status: receipt.status,
      answered,
      skipped: (progress?.skipped ?? []).filter((id) => id !== question.id),
    };
    set({
      pending: false,
      submitError: false,
      localJudge: null,
      settled: {
        questionId: receipt.questionId,
        result: receipt.result,
        correctAnswer: receipt.correctAnswer,
      },
      progress: nextProgress,
    });
  },
  retrySubmit: async () => {
    // 同提交编排,不清所选(BR-05)
    await get().submitAnswer();
  },
  submitGrading: async () => {
    const { scope, questions, progress, currentIndex, selectedAnswer } = get();
    const question =
      currentIndex === null ? undefined : questions[currentIndex];
    if (!scope || !question || selectedAnswer === null) return;
    // 批改中占位(C-7):pending 落态,作答保留;零本地判定(判定由服务端 AI 推导)
    set({ pending: true, submitError: false });
    const result = await gradeShortAnswerRequest({
      subject: scope.subject,
      chapter: scope.chapter,
      questionId: question.id,
      answer: selectedAnswer,
    });
    if (!result.ok) {
      // 批改未返回不落定(BR-05):作答保留,落重试态;进度与错题零变更
      set({ pending: false, submitError: true });
      return;
    }
    const receipt = result.data;
    const answered = [
      ...(progress?.answered ?? []).filter(
        (item) => item.questionId !== question.id,
      ),
      {
        questionId: receipt.questionId,
        result: receipt.result,
        points: receipt.points,
      },
    ];
    const nextProgress: PracticeProgressView = {
      status: receipt.status,
      answered,
      skipped: (progress?.skipped ?? []).filter((id) => id !== question.id),
    };
    set({
      pending: false,
      submitError: false,
      graded: {
        questionId: receipt.questionId,
        result: receipt.result,
        points: receipt.points,
      },
      progress: nextProgress,
    });
  },
  retryGrading: async () => {
    // 同提交批改编排,不清作答(BR-05)
    await get().submitGrading();
  },
  skipCurrent: async () => {
    const { scope, questions, progress, currentIndex } = get();
    const question =
      currentIndex === null ? undefined : questions[currentIndex];
    if (!scope || !question) return;
    set({ pending: true });
    const result = await skipPracticeQuestion({
      subject: scope.subject,
      chapter: scope.chapter,
      questionId: question.id,
    });
    if (!result.ok) {
      set({ pending: false });
      return;
    }
    // 乐观更新 skipped 并跳转下一未答;跳过暂存一并清除
    const nextProgress: PracticeProgressView = {
      status: progress?.status ?? "in_progress",
      answered: progress?.answered ?? [],
      skipped: progress?.skipped?.includes(question.id)
        ? progress.skipped
        : [...(progress?.skipped ?? []), question.id],
    };
    set({
      pending: false,
      progress: nextProgress,
      currentIndex: findNextUnanswered(questions, nextProgress),
      selectedAnswer: null,
      localJudge: null,
      settled: null,
      graded: null,
      submitError: false,
    });
  },
  jumpTo: (index) => {
    const { questions } = get();
    if (index < 0 || index >= questions.length) return;
    set({
      currentIndex: index,
      selectedAnswer: null,
      localJudge: null,
      settled: null,
      graded: null,
      submitError: false,
    });
  },
}));
