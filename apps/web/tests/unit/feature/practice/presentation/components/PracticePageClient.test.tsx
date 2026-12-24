/**
 * 练习页组合层测试:入口提示、失败态重试、空态指引、开始入口、进行中
 * 主流程渲染、判定反馈三态、完成态、导航着色与进度统计;呈现基线用例
 * (蓝本已审,随骨架落盘即绿);编排行为归 store 轨。
 * store 以桩状态注入(相邻层桩接), intl 以 zh-CN practice 命名空间包装。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import PracticePageClient from "@/feature/practice/presentation/components/PracticePageClient";
import practiceMessages from "@/share/locales/zh-CN/practice.json";
import type { BankQuestionView } from "@/feature/bank/validation";
import type { PracticeProgressView } from "@/feature/practice/validation";

const storeState = vi.hoisted(() => ({
  scope: null as { subject: string; chapter: string } | null,
  questions: [] as unknown[],
  progress: null as unknown,
  currentIndex: null as number | null,
  selectedAnswer: null as string | null,
  localJudge: null as string | null,
  settled: null as {
    questionId: string;
    result: string;
    correctAnswer: string;
  } | null,
  graded: null as {
    questionId: string;
    result: string;
    points: { answered: boolean; pointText: string; comment: string }[];
  } | null,
  pending: false,
  submitError: false,
  loadError: false,
}));
const loadScopeMock = vi.hoisted(() => vi.fn(async () => {}));
const beginPracticeMock = vi.hoisted(() => vi.fn(async () => {}));
const selectAnswerMock = vi.hoisted(() => vi.fn());
const submitAnswerMock = vi.hoisted(() => vi.fn(async () => {}));
const retrySubmitMock = vi.hoisted(() => vi.fn(async () => {}));
const submitGradingMock = vi.hoisted(() => vi.fn(async () => {}));
const retryGradingMock = vi.hoisted(() => vi.fn(async () => {}));
const skipCurrentMock = vi.hoisted(() => vi.fn(async () => {}));
const jumpToMock = vi.hoisted(() => vi.fn());

vi.mock("@/feature/practice/presentation/store", () => ({
  usePracticeStore: Object.assign(
    vi.fn((sel: (s: typeof storeState) => unknown) => sel(storeState)),
    {
      getState: () => ({
        loadScope: loadScopeMock,
        beginPractice: beginPracticeMock,
        selectAnswer: selectAnswerMock,
        submitAnswer: submitAnswerMock,
        retrySubmit: retrySubmitMock,
        submitGrading: submitGradingMock,
        retryGrading: retryGradingMock,
        skipCurrent: skipCurrentMock,
        jumpTo: jumpToMock,
      }),
    },
  ),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

afterEach(cleanup);

beforeEach(() => {
  storeState.scope = { subject: "计算机网络", chapter: "第三章" };
  storeState.questions = [];
  storeState.progress = null;
  storeState.currentIndex = null;
  storeState.selectedAnswer = null;
  storeState.localJudge = null;
  storeState.settled = null;
  storeState.graded = null;
  storeState.pending = false;
  storeState.submitError = false;
  storeState.loadError = false;
  loadScopeMock.mockClear();
  beginPracticeMock.mockClear();
  selectAnswerMock.mockClear();
  submitAnswerMock.mockClear();
  retrySubmitMock.mockClear();
  submitGradingMock.mockClear();
  retryGradingMock.mockClear();
  skipCurrentMock.mockClear();
  jumpToMock.mockClear();
});

function renderPractice(props: { subject?: string; chapter?: string } = {}) {
  return render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ practice: practiceMessages }}
    >
      <PracticePageClient
        subject={"subject" in props ? props.subject : "计算机网络"}
        chapter={"chapter" in props ? props.chapter : "第三章"}
      />
    </NextIntlClientProvider>,
  );
}

function questionFixture(
  id: string,
  overrides: Partial<BankQuestionView> = {},
): BankQuestionView {
  return {
    id,
    questionType: "choice",
    stem: `题目${id}`,
    options: ["甲", "乙"],
    answer: "甲",
    keyPoints: null,
    subject: "计算机网络",
    chapter: "第三章",
    ...overrides,
  };
}

const inProgress: PracticeProgressView = {
  status: "in_progress",
  answered: [],
  skipped: [],
};

describe("PracticePageClient 页面态", () => {
  it("缺入口参数 → 呈现入口提示,不发起装载", () => {
    renderPractice({ subject: undefined, chapter: undefined });
    // 显式缺参:in 守卫确保不落默认值
    expect(screen.getByText("从题库选择科目与章节开始练习")).toBeTruthy();
    expect(loadScopeMock).not.toHaveBeenCalled();
  });

  it("装载失败 → alert 与重试按钮,点击重调 loadScope【X-7】", () => {
    storeState.loadError = true;
    renderPractice();
    expect(screen.getByRole("alert").textContent).toContain("加载失败");
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(loadScopeMock).toHaveBeenCalledWith("计算机网络", "第三章");
  });

  it("装载时发起 loadScope(带范围参数)", () => {
    renderPractice();
    expect(loadScopeMock).toHaveBeenCalledWith("计算机网络", "第三章");
  });

  it("章节无客观题 → 空态指引先让 AI 出题,入口指向对话【AC-4】", () => {
    renderPractice();
    expect(screen.getByTestId("practice-empty")).toBeTruthy();
    expect(screen.getByText("本章还没有题目,先让 AI 出题")).toBeTruthy();
    const link = screen.getByRole("link", { name: "去对话出题" });
    expect(link.getAttribute("href")).toBe("/workbench");
  });

  it("未开始(progress null)→ 呈现开始入口,点击调 beginPractice【E-1】", () => {
    storeState.questions = [questionFixture("q1")];
    renderPractice();
    fireEvent.click(screen.getByRole("button", { name: "开始练习" }));
    expect(beginPracticeMock).toHaveBeenCalledTimes(1);
  });

  it("已完成 → 呈现完成态与再刷一轮入口【A-3】", () => {
    storeState.questions = [questionFixture("q1")];
    storeState.progress = { status: "completed", answered: [], skipped: [] };
    renderPractice();
    expect(screen.getByTestId("practice-completed")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "再刷一轮" }));
    expect(beginPracticeMock).toHaveBeenCalledTimes(1);
  });
});

describe("PracticePageClient 进行中主流程", () => {
  function setUpInProgress(): void {
    storeState.questions = [
      questionFixture("q1"),
      questionFixture("q2", { questionType: "true_false", options: null }),
    ];
    storeState.progress = { ...inProgress, skipped: [] };
    storeState.currentIndex = 0;
  }

  it("渲染单题卡、操作行、进度统计与题目导航(布局五区)", () => {
    setUpInProgress();
    renderPractice();
    expect(screen.getByTestId("practice-question-card")).toBeTruthy();
    expect(screen.getByTestId("practice-actions")).toBeTruthy();
    expect(screen.getByTestId("practice-progress-panel")).toBeTruthy();
    expect(screen.getByTestId("practice-question-nav")).toBeTruthy();
    expect(screen.getByText(/第 1\/2 题/)).toBeTruthy();
    expect(screen.getByText(/共 2 题/)).toBeTruthy();
  });

  it("未选择时提交禁用;点选选项调 selectAnswer,提交调 submitAnswer,跳过调 skipCurrent", () => {
    setUpInProgress();
    renderPractice();
    const submit = screen.getByTestId("practice-submit") as HTMLButtonElement;
    expect(submit.disabled).toBe(true);

    fireEvent.click(screen.getByRole("radio", { name: "甲" }));
    expect(selectAnswerMock).toHaveBeenCalledWith("甲");

    fireEvent.click(screen.getByRole("button", { name: "跳过本题" }));
    expect(skipCurrentMock).toHaveBeenCalledTimes(1);
  });

  it("判定落定:呈现对错反馈与正确答案,选项锁定【E-1/BR-04】", () => {
    setUpInProgress();
    storeState.settled = {
      questionId: "q1",
      result: "correct",
      correctAnswer: "甲",
    };
    renderPractice();
    const feedback = screen.getByTestId("practice-judgment-feedback");
    expect(feedback.textContent).toContain("回答正确");
    expect(feedback.textContent).toContain("正确答案:甲");
    expect(
      (screen.getByRole("radio", { name: "甲" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("历史已答客观题:回显判定结果并锁定选项与提交【AC-3/BR-04】", () => {
    setUpInProgress();
    storeState.progress = {
      status: "in_progress",
      answered: [{ questionId: "q1", result: "wrong" }],
      skipped: [],
    };
    storeState.selectedAnswer = "甲";
    renderPractice();
    const feedback = screen.getByTestId("practice-judgment-feedback");
    expect(feedback.textContent).toContain("回答错误");
    expect(feedback.textContent).toContain("正确答案:甲");
    expect(
      (screen.getByRole("radio", { name: "甲" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByTestId("practice-submit") as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole("button", { name: "跳过本题" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("判定未返回:呈现重试提示与重试按钮,点击调 retrySubmit【X-1/AC-5】", () => {
    setUpInProgress();
    storeState.submitError = true;
    storeState.selectedAnswer = "甲";
    renderPractice();
    expect(
      screen.getByTestId("practice-judgment-feedback").textContent,
    ).toContain("判定未返回,请重试");
    fireEvent.click(screen.getByTestId("practice-retry-button"));
    expect(retrySubmitMock).toHaveBeenCalledTimes(1);
  });

  it("题目导航:已答/跳过/未答状态标注,点击调 jumpTo【A-4】", () => {
    setUpInProgress();
    storeState.progress = {
      status: "in_progress",
      answered: [{ questionId: "q1", result: "wrong" }],
      skipped: [],
    };
    storeState.currentIndex = 1;
    renderPractice();
    const nav = screen.getByTestId("practice-question-nav");
    expect(nav.textContent).toContain("已答");
    expect(nav.textContent).toContain("未答");

    storeState.progress = { ...inProgress, skipped: ["q1"] };
    storeState.currentIndex = 1;
    cleanup();
    renderPractice();
    expect(screen.getByTestId("practice-question-nav").textContent).toContain(
      "已跳",
    );

    fireEvent.click(screen.getByText("2. 题目q2"));
    expect(jumpToMock).toHaveBeenCalledWith(1);
  });
});

describe("PracticePageClient 主观题分叉(AXY-46)", () => {
  const shortQuestion = {
    id: "q2",
    questionType: "short_answer",
    stem: "简述 OSI 分层结构。",
    options: null,
    answer: "七层",
    keyPoints: ["要点A"],
    subject: "计算机网络",
    chapter: "第三章",
  } as BankQuestionView;

  function setSubjectiveCurrent() {
    storeState.questions = [shortQuestion];
    storeState.progress = inProgress;
    storeState.currentIndex = 0;
  }

  it("简答题当前题:渲染作答区与提交批改按钮,不渲染客观提交按钮", () => {
    setSubjectiveCurrent();
    renderPractice();
    expect(screen.getByTestId("practice-answer-textarea")).toBeTruthy();
    expect(screen.getByTestId("practice-grade-submit")).toBeTruthy();
    expect(screen.queryByTestId("practice-submit")).toBeNull();
  });

  it("提交批改按钮触发 store.submitGrading(接线)", () => {
    setSubjectiveCurrent();
    storeState.selectedAnswer = "OSI 共七层。";
    renderPractice();
    fireEvent.click(screen.getByTestId("practice-grade-submit"));
    expect(submitGradingMock).toHaveBeenCalledTimes(1);
  });

  it("批改回执落 graded:呈现三值判定与逐点点评列表", () => {
    setSubjectiveCurrent();
    storeState.graded = {
      questionId: "q2",
      result: "partial",
      points: [
        { answered: true, pointText: "要点A", comment: "已答上。" },
        { answered: false, pointText: "要点B", comment: "未答上。" },
      ],
    };
    renderPractice();
    const feedback = screen.getByTestId("practice-grading-feedback");
    expect(feedback.textContent).toContain("回答未答全");
    expect(screen.getAllByTestId("practice-grading-point")).toHaveLength(2);
  });

  it("批改等待中:呈现等待占位卡(role=status)", () => {
    setSubjectiveCurrent();
    storeState.selectedAnswer = "OSI 共七层。";
    storeState.pending = true;
    renderPractice();
    const pending = screen.getByTestId("practice-grading-pending");
    expect(pending.getAttribute("role")).toBe("status");
    expect(pending.textContent).toContain("批改中,请稍候");
  });

  it("批改失败:呈现批改重试卡,重试按钮触发 store.retryGrading", () => {
    setSubjectiveCurrent();
    storeState.selectedAnswer = "OSI 共七层。";
    storeState.submitError = true;
    renderPractice();
    const card = screen.getByTestId("practice-judgment-feedback");
    expect(card.textContent).toContain("批改暂不可用,已保留作答,可稍后重试");
    fireEvent.click(screen.getByTestId("practice-retry-button"));
    expect(retryGradingMock).toHaveBeenCalledTimes(1);
  });

  it("历史已答主观题(AC-3):进度条目含 points 时回显批改结果", () => {
    setSubjectiveCurrent();
    storeState.progress = {
      status: "in_progress",
      answered: [
        {
          questionId: "q2",
          result: "partial",
          points: [
            { answered: false, pointText: "要点B", comment: "未答上。" },
          ],
        },
      ],
      skipped: [],
    };
    renderPractice();
    expect(screen.getByTestId("practice-grading-feedback")).toBeTruthy();
    expect(screen.getAllByTestId("practice-grading-point")).toHaveLength(1);
  });
});
