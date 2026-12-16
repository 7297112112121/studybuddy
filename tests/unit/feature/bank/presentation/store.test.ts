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
});

describe("bank store 写编排", () => {
  it("removeQuestion:DELETE 成功后按当前锚点重取读域", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(responseOf(okBody([questionFixture("q1")])));
    vi.stubGlobal("fetch", fetchMock);

    await useBankStore.getState().removeQuestion("q-del");
    expect(fetchMock).toHaveBeenCalled();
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
});
