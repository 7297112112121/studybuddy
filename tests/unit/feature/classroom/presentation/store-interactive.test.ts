/**
 * 课堂代码 store 交互运行编排单测:发起交互会话、输出批次累积交错呈现、
 * exit 终态收口、覆盖式重跑(终止旧会话+新会话)、输入提交 outcome 分流、
 * 终止处置。fetch 与 EventSource 经 vi.stubGlobal 桩接;store 为模块单例,
 * 每例前重置为初始快照。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API_ERROR } from "@/config/error";
import { useClassroomStore } from "@/feature/classroom/presentation/store";

/** 手工驱动型 EventSource 桩:emit/close 由用例驱动。 */
class FakeEventSource {
  static instances: FakeEventSource[] = [];
  onmessage: ((ev: { data: string }) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  closed = false;

  constructor(public url: string) {
    FakeEventSource.instances.push(this);
  }

  close(): void {
    this.closed = true;
  }

  emit(payload: unknown): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  fail(): void {
    this.onerror?.(new Error("stream_failed"));
  }
}

type FetchRoutes = {
  runStart?: unknown;
  runInput?: unknown;
  runTerminate?: unknown;
};

let fetchRoutes: FetchRoutes;
let postUrls: string[];
let postBodies: unknown[];

async function interactiveFetchStub(
  url: unknown,
  init?: RequestInit,
): Promise<{ json: () => Promise<unknown> }> {
  const urlText = String(url);
  if (init?.method === "POST") {
    postUrls.push(urlText);
    postBodies.push(
      init.body === undefined ? null : JSON.parse(String(init.body)),
    );
  }
  if (urlText.endsWith("/run/input")) {
    const provided = fetchRoutes.runInput;
    return {
      json: async () => provided ?? { ok: true, data: null },
    };
  }
  if (urlText.endsWith("/run/terminate")) {
    return {
      json: async () =>
        fetchRoutes.runTerminate ?? {
          ok: true,
          data: { runId: "r-term", status: "terminated" },
        },
    };
  }
  if (urlText.endsWith("/run")) {
    return {
      json: async () =>
        fetchRoutes.runStart ?? { ok: true, data: { sessionId: "s1" } },
    };
  }
  return { json: async () => ({ ok: true, data: null }) };
}

/** 预置已装载且选中份有内容的 store 状态。 */
function primeStore(): void {
  useClassroomStore.setState({
    ...useClassroomStore.getInitialState(),
    loaded: true,
    codes: [
      {
        id: "c1",
        name: "交互练习",
        language: "python",
        updatedAt: "2026-12-14T00:00:00.000Z",
      },
    ],
    selectedId: "c1",
    content: "name = input()",
    language: "python",
  });
}

async function lastSource(): Promise<FakeEventSource> {
  return FakeEventSource.instances.at(-1)!;
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(interactiveFetchStub));
  vi.stubGlobal("EventSource", FakeEventSource);
  FakeEventSource.instances = [];
  fetchRoutes = {};
  postUrls = [];
  postBodies = [];
  useClassroomStore.setState(useClassroomStore.getInitialState());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("store 交互运行编排", () => {
  it("发起交互会话成功:会话态进入运行中且会话标识落位", async () => {
    primeStore();
    const store = useClassroomStore.getState();

    await store.runInteractive();

    const state = useClassroomStore.getState();
    expect(state.interactiveStatus).toBe("running");
    expect(state.interactiveSessionId).toBe("s1");
  });

  it("输出批次事件逐条累积交错呈现条目", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    const source = await lastSource();

    source.emit({ type: "output", stream: "stdout", chunk: "1" });

    expect(useClassroomStore.getState().transcript).toEqual([
      { kind: "output", text: "1" },
    ]);
  });

  it("exit 事件收口:会话态退场、终态结果落位、订阅关闭", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    const source = await lastSource();

    source.emit({
      type: "exit",
      status: "completed",
      message: null,
      durationMs: 120,
    });

    const state = useClassroomStore.getState();
    expect(state.interactiveStatus).toBe("exited");
    expect(state.runResult).toMatchObject({ status: "completed" });
    expect(source.closed).toBe(true);
  });

  it("运行阶段再次发起=覆盖式重跑:终止旧会话、新会话替换、交错呈现重置", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    const source = await lastSource();
    source.emit({ type: "output", stream: "stdout", chunk: "旧输出" });

    await useClassroomStore.getState().runInteractive();

    const state = useClassroomStore.getState();
    expect(
      postUrls.filter((url) => url.endsWith("/run/terminate")),
    ).toHaveLength(1);
    expect(state.interactiveSessionId).toBe("s1");
    expect(state.interactiveStatus).toBe("running");
    expect(state.transcript).toEqual([]);
  });

  it("空串输入提交送达(等价回车)", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();

    const outcome = await useClassroomStore
      .getState()
      .submitInteractiveInput("");

    expect(outcome.ok).toBe(true);
    expect(postBodies.at(-1)).toMatchObject({ sessionId: "s1", text: "" });
  });

  it("超限输入提交拒绝:不发请求且字段错误指明输入超限", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();

    const outcome = await useClassroomStore
      .getState()
      .submitInteractiveInput("a".repeat(2001));

    expect(outcome.ok).toBe(false);
    expect(outcome.ok === false && outcome.fieldErrors?.text).toBeDefined();
    expect(postUrls.filter((url) => url.endsWith("/run/input"))).toHaveLength(
      0,
    );
  });

  it("终止处置:终止请求发出且会话态退场", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();

    const stopped = await useClassroomStore.getState().terminateInteractive();

    expect(stopped).toBe(true);
    expect(useClassroomStore.getState().interactiveStatus).toBe("exited");
  });

  it("流通道异常:失败轻标记落位,可重试", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    const source = await lastSource();

    source.fail();

    expect(useClassroomStore.getState().runError).toBe(true);
    expect(useClassroomStore.getState().interactiveStatus).toBe("exited");
    expect(API_ERROR).toBeDefined();
  });
});
