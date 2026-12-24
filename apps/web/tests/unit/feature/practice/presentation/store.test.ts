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
  graded: null,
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
  it("loadScope:并行装载章节题目与进度,全题型入库序并定位下一未答【E-1/A-2】", async () => {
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
    expect(state.questions.map((q) => q.id)).toEqual(["q1", "q2", "q3", "q4"]);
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

  it("submitAnswer 失败:清除本地即时判定,不残留对错反馈【BR-05/AC-5】", async () => {
    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
      questions: [questionFixture("q1")],
      progress: { status: "in_progress", answered: [], skipped: [] },
      currentIndex: 0,
      selectedAnswer: "乙",
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValue(responseOf(errorBody("SAVE_FAILED")));
    vi.stubGlobal("fetch", fetchMock);

    await usePracticeStore.getState().submitAnswer();
    const state = usePracticeStore.getState();
    expect(state.submitError).toBe(true);
    expect(state.localJudge).toBeNull();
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

  it("skipCurrent:重复跳题幂等,skipped 单条不重复追加", async () => {
    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
      questions: [questionFixture("q1"), questionFixture("q2")],
      progress: { status: "in_progress", answered: [], skipped: ["q1"] },
      currentIndex: 0,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(responseOf(okBody(undefined))),
    );

    await usePracticeStore.getState().skipCurrent();
    const state = usePracticeStore.getState();
    expect(state.progress!.skipped).toEqual(["q1"]);
    expect(state.currentIndex).toBe(1);
  });

  it("skipCurrent:请求失败 → pending 复位,skipped/导航/所选不变", async () => {
    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
      questions: [questionFixture("q1"), questionFixture("q2")],
      progress: { status: "in_progress", answered: [], skipped: [] },
      currentIndex: 0,
      selectedAnswer: "甲",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(responseOf(errorBody("SAVE_FAILED"))),
    );

    await usePracticeStore.getState().skipCurrent();
    const state = usePracticeStore.getState();
    expect(state.pending).toBe(false);
    expect(state.progress!.skipped).toEqual([]);
    expect(state.currentIndex).toBe(0);
    expect(state.selectedAnswer).toBe("甲");
  });

  it("skipCurrent:无进度行 → 建进度(进行中)且 skipped 单条", async () => {
    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
      questions: [questionFixture("q1"), questionFixture("q2")],
      progress: null,
      currentIndex: 0,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(responseOf(okBody(undefined))),
    );

    await usePracticeStore.getState().skipCurrent();
    const state = usePracticeStore.getState();
    expect(state.progress).toEqual({
      status: "in_progress",
      answered: [],
      skipped: ["q1"],
    });
    expect(state.currentIndex).toBe(1);
  });

  it("skipCurrent:无 scope → 空操作不发起请求", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await usePracticeStore.getState().skipCurrent();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("submitAnswer:无进度行回执落定 → 进度自回执构建,本地判定清除", async () => {
    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
      questions: [questionFixture("q1")],
      progress: null,
      currentIndex: 0,
      selectedAnswer: "甲",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        responseOf(
          okBody({
            questionId: "q1",
            result: "correct",
            correctAnswer: "甲",
            status: "in_progress",
          }),
        ),
      ),
    );

    await usePracticeStore.getState().submitAnswer();
    const state = usePracticeStore.getState();
    expect(state.progress).toEqual({
      status: "in_progress",
      answered: [{ questionId: "q1", result: "correct" }],
      skipped: [],
    });
    expect(state.settled).toEqual({
      questionId: "q1",
      result: "correct",
      correctAnswer: "甲",
    });
    expect(state.localJudge).toBeNull();
    expect(state.pending).toBe(false);
  });

  it("submitAnswer:同题旧记录被回执替换,skipped 集移除该题", async () => {
    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
      questions: [questionFixture("q1")],
      progress: {
        status: "in_progress",
        answered: [{ questionId: "q1", result: "wrong" }],
        skipped: ["q1"],
      },
      currentIndex: 0,
      selectedAnswer: "甲",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        responseOf(
          okBody({
            questionId: "q1",
            result: "correct",
            correctAnswer: "甲",
            status: "in_progress",
          }),
        ),
      ),
    );

    await usePracticeStore.getState().submitAnswer();
    const state = usePracticeStore.getState();
    expect(state.progress!.answered).toEqual([
      { questionId: "q1", result: "correct" },
    ]);
    expect(state.progress!.skipped).toEqual([]);
  });

  it("submitAnswer:未选择/无当前题/无 scope → 空操作不发起请求", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const base = {
      scope: { subject: "计算机网络", chapter: "第三章" },
      questions: [questionFixture("q1")],
      progress: { status: "in_progress" as const, answered: [], skipped: [] },
    };

    usePracticeStore.setState({
      ...base,
      currentIndex: 0,
      selectedAnswer: null,
    });
    await usePracticeStore.getState().submitAnswer();
    expect(fetchMock).not.toHaveBeenCalled();

    usePracticeStore.setState({
      ...base,
      currentIndex: null,
      selectedAnswer: "甲",
    });
    await usePracticeStore.getState().submitAnswer();
    expect(fetchMock).not.toHaveBeenCalled();

    usePracticeStore.setState({
      scope: null,
      questions: [questionFixture("q1")],
      progress: { status: "in_progress" as const, answered: [], skipped: [] },
      currentIndex: 0,
      selectedAnswer: "甲",
    });
    await usePracticeStore.getState().submitAnswer();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("beginPractice:无 scope → 空操作;请求失败 → 进度不写入", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(responseOf(errorBody("PRACTICE_CHAPTER_EMPTY")));
    vi.stubGlobal("fetch", fetchMock);

    await usePracticeStore.getState().beginPractice();
    expect(fetchMock).not.toHaveBeenCalled();

    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
    });
    await usePracticeStore.getState().beginPractice();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(usePracticeStore.getState().progress).toBeNull();
  });

  it("loadScope:并发装载竞态守卫——过期回执丢弃,仅最新装载写状态", async () => {
    let resolveFirstBank!: (v: unknown) => void;
    let resolveFirstProgress!: (v: unknown) => void;
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirstBank = resolve;
        }),
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirstProgress = resolve;
        }),
      )
      .mockResolvedValueOnce(responseOf(okBody([questionFixture("b1")])))
      .mockResolvedValueOnce(
        responseOf(
          okBody({ status: "in_progress", answered: [], skipped: [] }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const first = usePracticeStore.getState().loadScope("甲", "一");
    await usePracticeStore.getState().loadScope("乙", "二");
    resolveFirstBank(responseOf(okBody([questionFixture("a1")])));
    resolveFirstProgress(
      responseOf(okBody({ status: "in_progress", answered: [], skipped: [] })),
    );
    await first;

    const state = usePracticeStore.getState();
    expect(state.scope).toEqual({ subject: "乙", chapter: "二" });
    expect(state.questions.map((q) => q.id)).toEqual(["b1"]);
    expect(state.loadError).toBe(false);
  });

  it("loadScope:题库读失败(进度读成功)→ loadError 落态【X-7】", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(responseOf(errorBody("LOAD_FAILED")))
      .mockResolvedValueOnce(
        responseOf(
          okBody({ status: "in_progress", answered: [], skipped: [] }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await usePracticeStore.getState().loadScope("计算机网络", "第三章");
    expect(usePracticeStore.getState().loadError).toBe(true);
    expect(usePracticeStore.getState().scope).toBeNull();
  });

  it("loadScope:失败后再装载成功 → loadError 清除且状态写入", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(responseOf(errorBody("LOAD_FAILED")))
      .mockResolvedValueOnce(responseOf(errorBody("LOAD_FAILED")))
      .mockResolvedValueOnce(responseOf(okBody([questionFixture("q1")])))
      .mockResolvedValueOnce(
        responseOf(
          okBody({ status: "in_progress", answered: [], skipped: [] }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await usePracticeStore.getState().loadScope("计算机网络", "第三章");
    expect(usePracticeStore.getState().loadError).toBe(true);
    await usePracticeStore.getState().loadScope("计算机网络", "第三章");
    const state = usePracticeStore.getState();
    expect(state.loadError).toBe(false);
    expect(state.questions.map((q) => q.id)).toEqual(["q1"]);
    expect(state.currentIndex).toBe(0);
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

describe("practice store 批改编排(AXY-46,空壳期实现缺失型红)", () => {
  it("submitGrading:批改回执落 graded,进度 answered 追加含 points【S-01/S-04】", async () => {
    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
      questions: [
        questionFixture("q1", {
          questionType: "short_answer",
          options: null,
          keyPoints: ["要点A"],
        }),
      ],
      progress: { status: "in_progress", answered: [], skipped: [] },
      currentIndex: 0,
      selectedAnswer: "OSI 共七层。",
    });
    const fetchMock = vi.fn().mockResolvedValue(
      responseOf(
        okBody({
          questionId: "q1",
          result: "correct",
          points: [{ answered: true, pointText: "要点A", comment: "已答上。" }],
          status: "in_progress",
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await usePracticeStore.getState().submitGrading();
    const state = usePracticeStore.getState();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(state.graded).toEqual({
      questionId: "q1",
      result: "correct",
      points: [{ answered: true, pointText: "要点A", comment: "已答上。" }],
    });
    expect(state.submitError).toBe(false);
    expect(state.progress!.answered).toEqual([
      {
        questionId: "q1",
        result: "correct",
        points: [{ answered: true, pointText: "要点A", comment: "已答上。" }],
      },
    ]);
  });

  it("submitGrading 失败:submitError 落态,作答保留,零落定【S-09/AC-5】", async () => {
    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
      questions: [
        questionFixture("q1", {
          questionType: "short_answer",
          options: null,
          keyPoints: ["要点A"],
        }),
      ],
      progress: { status: "in_progress", answered: [], skipped: [] },
      currentIndex: 0,
      selectedAnswer: "OSI 共七层。",
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValue(responseOf(errorBody("AI_GRADING_FAILED")));
    vi.stubGlobal("fetch", fetchMock);

    await usePracticeStore.getState().submitGrading();
    const state = usePracticeStore.getState();
    expect(state.submitError).toBe(true);
    expect(state.selectedAnswer).toBe("OSI 共七层。");
    expect(state.graded).toBeNull();
    expect(state.progress!.answered).toEqual([]);
  });

  it("retryGrading:失败后原样重试,成功清除 submitError 并落 graded【S-09】", async () => {
    usePracticeStore.setState({
      scope: { subject: "计算机网络", chapter: "第三章" },
      questions: [
        questionFixture("q1", {
          questionType: "short_answer",
          options: null,
          keyPoints: ["要点A"],
        }),
      ],
      progress: { status: "in_progress", answered: [], skipped: [] },
      currentIndex: 0,
      selectedAnswer: "OSI 共七层。",
      submitError: true,
    });
    const fetchMock = vi.fn().mockResolvedValue(
      responseOf(
        okBody({
          questionId: "q1",
          result: "partial",
          points: [
            { answered: false, pointText: "要点A", comment: "未答上。" },
          ],
          status: "in_progress",
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await usePracticeStore.getState().retryGrading();
    const state = usePracticeStore.getState();
    expect(state.submitError).toBe(false);
    expect(state.graded!.result).toBe("partial");
    expect(state.selectedAnswer).toBe("OSI 共七层。");
  });
});
