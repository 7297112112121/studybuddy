/**
 * 课堂代码域统一接口客户端端点词汇测试(src/feature/classroom/requests.ts):
 * fetch/EventSource 全桩断言读端点接线与写端点请求组装(方法、URL、JSON 体、
 * content-type 头)与 SSE 订阅/退订;契约结果解析语义归契约切面测试。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createClassroomCode,
  fetchClassroomCode,
  fetchClassroomCodes,
  openRunStream,
  postRunInput,
  postRunTerminate,
  putClassroomCode,
  putLastOpenedCode,
  startInteractiveRun,
} from "@/feature/classroom/requests";
import { API_ROUTES, apiClassroomCode } from "@/config/routes";

function stubContractFetch(): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (): Promise<Response> => {
    return new Response(
      JSON.stringify({ ok: false, error: "INTERNAL_ERROR" }),
      {
        status: 500,
        headers: { "content-type": "application/json" },
      },
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function firstCall(fetchMock: ReturnType<typeof vi.fn>): [string, RequestInit] {
  return fetchMock.mock.calls[0] as [string, RequestInit];
}

describe("课堂代码读端点接线", () => {
  it("列表端点 GET 指向端点词汇 URL,无请求体", async () => {
    const fetchMock = stubContractFetch();

    await fetchClassroomCodes();

    const [fetchedUrl, init] = firstCall(fetchMock);
    expect(fetchedUrl).toBe(API_ROUTES.classroomCodes);
    expect(init.method).toBeUndefined();
    expect(init.body).toBeUndefined();
  });

  it("按份读端点 GET 指向按份 URL 词汇", async () => {
    const fetchMock = stubContractFetch();

    await fetchClassroomCode("c-1");

    const [fetchedUrl] = firstCall(fetchMock);
    expect(fetchedUrl).toBe(apiClassroomCode("c-1"));
  });
});

describe("课堂代码写端点请求组装", () => {
  it.each([
    [
      "新建课堂代码",
      () => createClassroomCode({ name: "排序练习", language: "python" }),
      "POST",
      API_ROUTES.classroomCodes,
      { name: "排序练习", language: "python" },
    ],
    [
      "按份保存",
      () =>
        putClassroomCode("c-1", {
          content: "print(1)",
          language: "python",
        }),
      "PUT",
      apiClassroomCode("c-1"),
      { content: "print(1)", language: "python" },
    ],
    [
      "指针写入",
      () => putLastOpenedCode({ lastOpenedCodeId: "c-1" }),
      "PUT",
      API_ROUTES.classroomCodeLastOpened,
      { lastOpenedCodeId: "c-1" },
    ],
    [
      "交互会话发起",
      () =>
        startInteractiveRun({
          codeId: "c-1",
          language: "python",
          content: "input()",
        }),
      "POST",
      API_ROUTES.classroomRun,
      { codeId: "c-1", language: "python", content: "input()" },
    ],
    [
      "交互输入提交",
      () => postRunInput({ sessionId: "s-1", text: "" }),
      "POST",
      API_ROUTES.classroomRunInput,
      { sessionId: "s-1", text: "" },
    ],
    [
      "交互终止",
      () => postRunTerminate({ sessionId: "s-1" }),
      "POST",
      API_ROUTES.classroomRunTerminate,
      { sessionId: "s-1" },
    ],
  ] as const)(
    "%s:%s 携带 JSON content-type 头并指向端点词汇 URL",
    async (_label, invoke, method, url, body) => {
      const fetchMock = stubContractFetch();

      await invoke();

      const [fetchedUrl, init] = firstCall(fetchMock);
      expect(fetchedUrl).toBe(url);
      expect(init.method).toBe(method);
      expect(JSON.parse(init.body as string)).toEqual(body);
      expect(init.headers).toMatchObject({
        "Content-Type": "application/json",
      });
    },
  );
});

describe("交互下行流订阅(openRunStream)", () => {
  class FakeEventSource {
    static instances: FakeEventSource[] = [];
    url: string;
    onmessage: ((event: { data: string }) => void) | null = null;
    onerror: (() => void) | null = null;
    closed = false;

    constructor(url: string) {
      this.url = url;
      FakeEventSource.instances.push(this);
    }

    close(): void {
      this.closed = true;
    }
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    FakeEventSource.instances = [];
  });

  it("订阅:EventSource 指向流端点词汇 URL 并携带会话标识", () => {
    vi.stubGlobal("EventSource", FakeEventSource);
    FakeEventSource.instances = [];

    openRunStream("s-1", {
      onEvent: () => undefined,
      onError: () => undefined,
    });

    expect(FakeEventSource.instances[0].url).toBe(
      `${API_ROUTES.classroomRunStream}?sessionId=${encodeURIComponent("s-1")}`,
    );
  });

  it("事件帧经契约复验后回调;偏离契约的帧不回调", () => {
    vi.stubGlobal("EventSource", FakeEventSource);
    FakeEventSource.instances = [];
    const onEvent = vi.fn();
    openRunStream("s-1", { onEvent, onError: () => undefined });
    const source = FakeEventSource.instances[0];

    source.onmessage?.({
      data: JSON.stringify({ type: "output", stream: "stdout", chunk: "1" }),
    });
    source.onmessage?.({ data: JSON.stringify({ type: "mystery" }) });

    expect(onEvent).toHaveBeenCalledTimes(1);
    expect(onEvent).toHaveBeenCalledWith({
      type: "output",
      stream: "stdout",
      chunk: "1",
    });
  });

  it("退订函数关闭 EventSource;连接错误回调 onError", () => {
    vi.stubGlobal("EventSource", FakeEventSource);
    FakeEventSource.instances = [];
    const onError = vi.fn();
    const unsubscribe = openRunStream("s-1", {
      onEvent: () => undefined,
      onError,
    });
    const source = FakeEventSource.instances[0];

    source.onerror?.();
    expect(onError).toHaveBeenCalledTimes(1);

    unsubscribe();
    expect(source.closed).toBe(true);
  });
});
