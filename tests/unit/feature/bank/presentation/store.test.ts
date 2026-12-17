/**
 * 题库 store 读/写编排单测:竞态守卫、失败落态与写后重取。fetch 经
 * vi.stubGlobal 桩接;store 为模块单例,每例前重置状态。空壳期:编排
 * 未实现,用例呈实现缺失型红(先红后绿)。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useBankStore } from "@/feature/bank/presentation/store";
import type {
  BankQuestionView,
  BankSubjectView,
} from "@/feature/bank/validation";

const initialState = {
  tree: [],
  questions: [],
  loadError: false,
  scope: null,
};

beforeEach(() => {
  useBankStore.setState({ ...initialState });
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

const treeFixture: BankSubjectView[] = [
  {
    subject: "计算机网络",
    chapters: [{ chapter: "第三章", count: 2 }],
  },
];

function questionFixture(id: string): BankQuestionView {
  return {
    id,
    questionType: "true_false",
    stem: `题目${id}`,
    options: null,
    answer: "对",
    keyPoints: null,
    subject: "计算机网络",
    chapter: "第三章",
  };
}

describe("bank store 读编排", () => {
  it("loadTree:请求分组索引并落态 tree;失败落 loadError 且未授权不落失败态", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(responseOf(okBody(treeFixture)))
      .mockResolvedValueOnce(responseOf(errorBody("LOAD_FAILED")))
      .mockResolvedValueOnce(responseOf(errorBody("UNAUTHORIZED")));
    vi.stubGlobal("fetch", fetchMock);

    await useBankStore.getState().loadTree();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(useBankStore.getState().tree).toEqual(treeFixture);
    expect(useBankStore.getState().loadError).toBe(false);

    await useBankStore.getState().loadTree();
    expect(useBankStore.getState().loadError).toBe(true);

    await useBankStore.getState().loadTree();
    expect(useBankStore.getState().loadError).toBe(false);
  });

  it("loadQuestions:按科目章节请求,scope 与 questions 落定;过期响应整体丢弃", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(responseOf(okBody([questionFixture("q1")])))
      .mockResolvedValueOnce(responseOf(okBody([questionFixture("q2")])));
    vi.stubGlobal("fetch", fetchMock);

    await useBankStore.getState().loadQuestions("计算机网络", "第三章");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(useBankStore.getState().scope).toEqual({
      subject: "计算机网络",
      chapter: "第三章",
    });
    expect(useBankStore.getState().questions).toEqual([questionFixture("q1")]);

    await useBankStore.getState().loadQuestions("计算机网络", "第四章");
    expect(useBankStore.getState().questions).toEqual([questionFixture("q2")]);
  });

  it("loadQuestions 技术失败:questions 清空且 loadError 落态;未授权不落失败态", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(responseOf(okBody([questionFixture("q1")])))
      .mockResolvedValueOnce(responseOf(errorBody("LOAD_FAILED")))
      .mockResolvedValueOnce(responseOf(errorBody("UNAUTHORIZED")));
    vi.stubGlobal("fetch", fetchMock);

    await useBankStore.getState().loadQuestions("计算机网络", "第三章");
    await useBankStore.getState().loadQuestions("计算机网络", "第四章");
    expect(useBankStore.getState().questions).toEqual([]);
    expect(useBankStore.getState().loadError).toBe(true);

    await useBankStore.getState().loadQuestions("计算机网络", "第五章");
    expect(useBankStore.getState().loadError).toBe(false);
  });

  it("章节读域竞态:后发先至,过期响应落库前整体丢弃(手工控阀)", async () => {
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() =>
        firstGate.then(() => responseOf(okBody([questionFixture("q1")]))),
      )
      .mockResolvedValueOnce(responseOf(okBody([questionFixture("q2")])));
    vi.stubGlobal("fetch", fetchMock);

    const first = useBankStore.getState().loadQuestions("计算机网络", "第三章");
    const second = useBankStore
      .getState()
      .loadQuestions("计算机网络", "第四章");
    await second;
    releaseFirst();
    await first;

    // 先发响应晚于后发落定:过期,questions 保持后发结果
    expect(useBankStore.getState().questions).toEqual([questionFixture("q2")]);
    expect(useBankStore.getState().scope).toEqual({
      subject: "计算机网络",
      chapter: "第四章",
    });
  });
});

describe("bank store 写编排", () => {
  it("removeQuestion:DELETE 成功后按当前锚点重取读域(tree 与章节域各一次)", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(responseOf(okBody([questionFixture("q1")])));
    vi.stubGlobal("fetch", fetchMock);

    await useBankStore.getState().removeQuestion("q-del");
    expect(fetchMock).toHaveBeenCalled();
  });

  it("removeQuestion 清除失败:回执失败且不触发读域重取(仅 DELETE 一次)", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(responseOf(errorBody("NOT_FOUND")));
    vi.stubGlobal("fetch", fetchMock);

    const result = await useBankStore.getState().removeQuestion("q-ghost");
    expect(result.ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("invalidateAll:整域重取(tree 与当前章节读域,各有锚点才取)", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(responseOf(okBody(treeFixture)));
    vi.stubGlobal("fetch", fetchMock);

    await useBankStore.getState().invalidateAll();
    expect(fetchMock).toHaveBeenCalled();
    expect(useBankStore.getState().tree).toEqual(treeFixture);
  });

  it("invalidateAll 无章节锚点:仅重取分组索引一次", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(responseOf(okBody(treeFixture)));
    vi.stubGlobal("fetch", fetchMock);

    await useBankStore.getState().invalidateAll();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("invalidateAll 有章节锚点:分组索引与章节读域并行重取", async () => {
    // 按 URL 分流造数:questions 端点回题目行,tree 端点回分组索引
    const fetchMock = vi.fn((input: unknown) => {
      const body = String(input).includes("questions")
        ? okBody([questionFixture("q1")])
        : okBody(treeFixture);
      return Promise.resolve(responseOf(body));
    });
    vi.stubGlobal("fetch", fetchMock);
    await useBankStore.getState().loadQuestions("计算机网络", "第三章");
    fetchMock.mockClear();

    await useBankStore.getState().invalidateAll();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(useBankStore.getState().tree).toEqual(treeFixture);
    expect(useBankStore.getState().questions).toEqual([questionFixture("q1")]);
  });
});
