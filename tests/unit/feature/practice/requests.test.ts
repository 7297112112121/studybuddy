/**
 * 练习域端点词汇单测:URL/方法/请求体组装与响应契约复验;fetch 桩接,
 * 载荷偏离契约归方向兜底码(GET→LOAD_FAILED/POST→SAVE_FAILED)。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchPracticeProgress,
  skipPracticeQuestion,
  startPractice,
  submitPracticeAnswer,
} from "@/feature/practice/requests";
import { API_ROUTES } from "@/config/routes";

afterEach(() => {
  vi.unstubAllGlobals();
});

function responseOf(body: unknown) {
  return { json: async () => body };
}

describe("practice requests 端点词汇", () => {
  it("fetchPracticeProgress:GET 组装 encode 查询参数,载荷过进度可空契约", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      responseOf({
        ok: true,
        data: { status: "in_progress", answered: [], skipped: ["q1"] },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchPracticeProgress("计算机网络", "第三章");
    const [url, init] = fetchMock.mock.calls[0]! as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      `${API_ROUTES.practiceProgress}?subject=${encodeURIComponent("计算机网络")}&chapter=${encodeURIComponent("第三章")}`,
    );
    expect(init?.method).toBeUndefined();
    expect(result).toEqual({
      ok: true,
      data: { status: "in_progress", answered: [], skipped: ["q1"] },
    });
  });

  it("fetchPracticeProgress:null 载荷(未开始态)与失败臂透传", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(responseOf({ ok: true, data: null }))
      .mockResolvedValueOnce(responseOf({ ok: false, error: "UNAUTHORIZED" }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await fetchPracticeProgress("s", "c")).toEqual({
      ok: true,
      data: null,
    });
    const failure = await fetchPracticeProgress("s", "c");
    expect(failure).toEqual({ ok: false, error: "UNAUTHORIZED" });
  });

  it("fetchPracticeProgress:载荷偏离契约 → 归读方向兜底码 LOAD_FAILED", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          responseOf({
            ok: true,
            data: { status: "abandoned", answered: [], skipped: [] },
          }),
        ),
    );

    const result = await fetchPracticeProgress("s", "c");
    expect(result).toEqual({ ok: false, error: "LOAD_FAILED" });
    consoleError.mockRestore();
  });

  it("startPractice:POST JSON 体组装 scope,成功载荷过进度契约", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      responseOf({
        ok: true,
        data: { status: "in_progress", answered: [], skipped: [] },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await startPractice({
      subject: "计算机网络",
      chapter: "第三章",
    });
    const [url, init] = fetchMock.mock.calls[0]! as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(API_ROUTES.practiceStart);
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(
      JSON.stringify({ subject: "计算机网络", chapter: "第三章" }),
    );
    expect(result.ok).toBe(true);
  });

  it("submitPracticeAnswer:POST 判定入参;回执 result 取值域偏离 → 归写方向兜底码", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        responseOf({
          ok: true,
          data: {
            questionId: "q1",
            result: "partial",
            correctAnswer: "甲",
            status: "in_progress",
          },
        }),
      )
      .mockResolvedValueOnce(
        responseOf({
          ok: true,
          data: {
            questionId: "q1",
            result: "correct",
            correctAnswer: "甲",
            status: "completed",
          },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const input = {
      subject: "s",
      chapter: "c",
      questionId: "q1",
      userAnswer: "甲",
    };
    const bad = await submitPracticeAnswer(input);
    expect(bad).toEqual({ ok: false, error: "SAVE_FAILED" });
    const good = await submitPracticeAnswer(input);
    expect(good.ok).toBe(true);
    consoleError.mockRestore();
  });

  it("skipPracticeQuestion:POST 跳题入参,无载荷成功臂透传", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(responseOf({ ok: true, data: undefined }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await skipPracticeQuestion({
      subject: "s",
      chapter: "c",
      questionId: "q1",
    });
    const [url, init] = fetchMock.mock.calls[0]! as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(API_ROUTES.practiceSkip);
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(
      JSON.stringify({ subject: "s", chapter: "c", questionId: "q1" }),
    );
    expect(result).toEqual({ ok: true, data: undefined });
  });
});
