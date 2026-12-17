/**
 * 练习 store 读/写编排单测:范围装载(客观题过滤/下一未答定位)、开始
 * 练习、两段式判定落定、失败保留所选可重试、跳题与导航跳转。fetch 经
 * vi.stubGlobal 桩接;store 为模块单例,每例前重置状态。空壳期:编排
 * 未实现,用例呈实现缺失型红(先红后绿)。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { usePracticeStore } from "@/feature/practice/presentation/store";
import type { BankQuestionView } from "@/feature/bank/validation";

const initialState = {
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
};

beforeEach(() => {
  usePracticeStore.setState({ ...initialState });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function okBody(data: unknown) {
  return { ok: true, data };
}

function errorBody(error: string) {
  return { ok: false, error };
}

function responseOf(body: unknown) {
  return { json: async () => body };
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

describe("practice store 读编排", () => {
  it("loadScope:并行装载章节题目与进度,过滤简答题并定位下一未答【E-1/A-2】", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        responseOf(
          okBody([
            questionFixture("q1"),
            questionFixture("q2"),
            questionFixture("q3", {
              questionType: "short_answer",
              options: null,
              keyPoints: ["要点"],
            }),
            questionFixture("q4", { questionType: "true_false" }),
          ]),
        ),
      )
      .mockResolvedValueOnce(
        responseOf(
          okBody({
            status: "in_progress",
            answered: [{ questionId: "q1", result: "correct" }],
            skipped: [],
          }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await usePracticeStore.getState().loadScope("计算机网络", "第三章");
    const state = usePracticeStore.getState();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(state.scope).toEqual({ subject: "计算机网络", chapter: "第三章" });
    expect(state.questions.map((q) => q.id)).toEqual(["q1", "q2", "q4"]);
    expect(state.progress).toEqual({
      status: "in_progress",
      answered: [{ questionId: "q1", result: "correct" }],
      skipped: [],
    });
    expect(state.currentIndex).toBe(1);
    expect(state.loadError).toBe(false);
  });

  it("loadScope:章节读失败 → loadError 落态【X-7】", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(responseOf(errorBody("LOAD_FAILED")));
    vi.stubGlobal("fetch", fetchMock);

    await usePracticeStore.getState().loadScope("计算机网络", "第三章");
    expect(usePracticeStore.getState().loadError).toBe(true);
  });
});

describe("practice store 写编排", () => {
  it("beginPractice:开始练习请求成功后进度落定【E-1】", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        responseOf(
          okBody({ status: "in_progress", answered: [], skipped: [] }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
    });

    await usePracticeStore.getState().beginPractice();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(usePracticeStore.getState().progress).toEqual({
      status: "in_progress",
      answered: [],
      skipped: [],
    });
  });

  it("submitAnswer:本地即时判定先行呈现,服务端回执落定 settled【E-1/D-07】", async () => {
    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
      questions: [questionFixture("q1")],
      progress: { status: "in_progress", answered: [], skipped: [] },
      currentIndex: 0,
      selectedAnswer: "甲",
    });
    const fetchMock = vi.fn().mockResolvedValue(
      responseOf(
        okBody({
          questionId: "q1",
          result: "correct",
          correctAnswer: "甲",
          status: "in_progress",
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await usePracticeStore.getState().submitAnswer();
    const state = usePracticeStore.getState();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(state.settled).toEqual({
      questionId: "q1",
      result: "correct",
      correctAnswer: "甲",
    });
    expect(state.localJudge).toBeNull();
    expect(state.submitError).toBe(false);
    expect(state.progress!.answered).toEqual([
      { questionId: "q1", result: "correct" },
    ]);
  });

  it("submitAnswer:本地即时判定先于回执呈现(本地对错先行,零等待)【D-07】", async () => {
    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
      questions: [questionFixture("q1", { answer: "甲" })],
      progress: { status: "in_progress", answered: [], skipped: [] },
      currentIndex: 0,
      selectedAnswer: "甲",
    });
    const fetchMock = vi.fn(
      () =>
        new Promise((resolve) => {
          setTimeout(
            () =>
              resolve(
                responseOf(
                  okBody({
                    questionId: "q1",
                    result: "correct",
                    correctAnswer: "甲",
                    status: "in_progress",
                  }),
                ),
              ),
            0,
          );
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const submitting = usePracticeStore.getState().submitAnswer();
    expect(usePracticeStore.getState().localJudge).toBe("correct");
    await submitting;
    expect(usePracticeStore.getState().localJudge).toBeNull();
  });

  it("submitAnswer 失败:submitError 落态,所选保留,零落定【X-1/AC-5】", async () => {
    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
      questions: [questionFixture("q1")],
      progress: { status: "in_progress", answered: [], skipped: [] },
      currentIndex: 0,
      selectedAnswer: "甲",
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValue(responseOf(errorBody("SAVE_FAILED")));
    vi.stubGlobal("fetch", fetchMock);

    await usePracticeStore.getState().submitAnswer();
    const state = usePracticeStore.getState();
    expect(state.submitError).toBe(true);
    expect(state.selectedAnswer).toBe("甲");
    expect(state.settled).toBeNull();
    expect(state.progress!.answered).toEqual([]);
  });

  it("retrySubmit:失败后原样重试,成功清除 submitError 并落定【X-1/AC-5】", async () => {
    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
      questions: [questionFixture("q1")],
      progress: { status: "in_progress", answered: [], skipped: [] },
      currentIndex: 0,
      selectedAnswer: "乙",
      submitError: true,
    });
    const fetchMock = vi.fn().mockResolvedValue(
      responseOf(
        okBody({
          questionId: "q1",
          result: "wrong",
          correctAnswer: "甲",
          status: "in_progress",
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await usePracticeStore.getState().retrySubmit();
    const state = usePracticeStore.getState();
    expect(state.submitError).toBe(false);
    expect(state.settled).toEqual({
      questionId: "q1",
      result: "wrong",
      correctAnswer: "甲",
    });
    expect(state.selectedAnswer).toBe("乙");
  });

  it("skipCurrent:跳题请求成功后 skipped 更新并跳转下一未答【A-4/BR-10】", async () => {
    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
      questions: [questionFixture("q1"), questionFixture("q2")],
      progress: { status: "in_progress", answered: [], skipped: [] },
      currentIndex: 0,
      selectedAnswer: "甲",
    });
    const fetchMock = vi.fn().mockResolvedValue(responseOf(okBody(undefined)));
    vi.stubGlobal("fetch", fetchMock);

    await usePracticeStore.getState().skipCurrent();
    const state = usePracticeStore.getState();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(state.progress!.skipped).toEqual(["q1"]);
    expect(state.currentIndex).toBe(1);
    expect(state.selectedAnswer).toBeNull();
  });
});

describe("practice store 本地导航(纯本地态,已实现)", () => {
  it("selectAnswer:暂存所选并清除上一次失败/本地判定态", () => {
    usePracticeStore.setState({
      selectedAnswer: "甲",
      localJudge: "wrong",
      submitError: true,
    });
    usePracticeStore.getState().selectAnswer("乙");
    const state = usePracticeStore.getState();
    expect(state.selectedAnswer).toBe("乙");
    expect(state.localJudge).toBeNull();
    expect(state.submitError).toBe(false);
  });

  it("jumpTo:合法索引跳转并清提交暂存;越界为空操作", () => {
    usePracticeStore.setState({
      questions: [questionFixture("q1"), questionFixture("q2")],
      currentIndex: 0,
      selectedAnswer: "甲",
      localJudge: "correct",
      settled: { questionId: "q1", result: "correct", correctAnswer: "甲" },
      submitError: false,
    });
    usePracticeStore.getState().jumpTo(1);
    const state = usePracticeStore.getState();
    expect(state.currentIndex).toBe(1);
    expect(state.selectedAnswer).toBeNull();
    expect(state.localJudge).toBeNull();
    expect(state.settled).toBeNull();

    usePracticeStore.getState().jumpTo(9);
    expect(usePracticeStore.getState().currentIndex).toBe(1);
  });
});
