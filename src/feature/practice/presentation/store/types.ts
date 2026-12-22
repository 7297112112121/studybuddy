/**
 * 练习 store 切片接口:按职责拆分的状态/编排类型与合并类型;各 slice
 * 经 StateCreator<PracticeState, [], [], XxxSlice> 组合进 index.ts。
 */
import type { BankQuestionView } from "@/feature/bank/validation";
import type {
  GradingPointView,
  PracticeGradingResult,
  PracticeJudgeResult,
  PracticeProgressView,
} from "@/feature/practice/validation";

/** 练习范围锚点(科目+章节),与题库域 scope 同形。 */
export type PracticeScope = { subject: string; chapter: string };

/** 装载/进度/导航切片:范围装载、开始练习与题目导航编排。 */
export interface SessionSlice {
  scope: PracticeScope | null;
  /** 该章题目(全题型,入库序;简答题以批改判定计入,AXY-46 BR-02)。 */
  questions: BankQuestionView[];
  progress: PracticeProgressView | null;
  /** 当前呈现题索引(下一未答;编排落定)。 */
  currentIndex: number | null;
  pending: boolean;
  loadError: boolean;
  /** 装载练习范围:题库章节题目(复用读面)与本人进度并行取数,定位
   *  下一未答题。 */
  loadScope: (subject: string, chapter: string) => Promise<void>;
  /** 开始练习:开/续/重置进度行,成功后刷新读域。 */
  beginPractice: () => Promise<void>;
  /** 跳过当前题(不判定不记录),跳转下一未答。 */
  skipCurrent: () => Promise<void>;
  /** 导航跳转(纯本地态,清提交暂存)。 */
  jumpTo: (index: number) => void;
}

/** 客观题作答与判定切片:暂存所选、本地即时判定与服务端复核编排。 */
export interface AnswerSlice {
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
  /** 判定未正常返回(可重试,BR-05);所选保留在 selectedAnswer。 */
  submitError: boolean;
  /** 本轮内暂存所选(纯本地态,提交前可改选)。 */
  selectAnswer: (answer: string) => void;
  /** 提交作答:本地即时判定先行呈现,服务端复核落定;失败落 submitError。 */
  submitAnswer: () => Promise<void>;
  /** 判定未返回后的原样重试(同提交,不清所选,BR-05)。 */
  retrySubmit: () => Promise<void>;
}

/** 简答批改切片:AI 批改回执落定与重试编排。 */
export interface GradingSlice {
  /** 服务端批改回执(落定态,主观题:三值判定+逐点点评,AC-3 回显)。 */
  graded: {
    questionId: string;
    result: PracticeGradingResult;
    points: GradingPointView[];
  } | null;
  /** 提交简答批改(AXY-46):AI 批改回执经三值推导单事务落定,失败不落定
   *  (submitError,作答保留可重试,BR-05);回执落 graded。
   *  TODO(AXY-46):实现编排主体(plan_and_implement)。 */
  submitGrading: () => Promise<void>;
  /** 批改未返回后的原样重试(同提交批改,不清作答,BR-05)。
   *  TODO(AXY-46):实现重试编排(plan_and_implement)。 */
  retryGrading: () => Promise<void>;
}

/** 合并 store 类型:三切片交叉。 */
export type PracticeState = SessionSlice & AnswerSlice & GradingSlice;
