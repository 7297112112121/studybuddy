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

describe("store 交互运行编排:事件分流边界", () => {
  it("等待提示:运行中收 waitingHint → awaiting(等待输入态)", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    const source = await lastSource();

    source.emit({ type: "waitingHint" });

    expect(useClassroomStore.getState().interactiveStatus).toBe("awaiting");
  });

  it("等待提示在非运行中状态不迁移(收束后不再产出提示)", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    const source = await lastSource();
    source.emit({ type: "waitingHint" });
    expect(useClassroomStore.getState().interactiveStatus).toBe("awaiting");

    source.emit({ type: "waitingHint" });
    expect(useClassroomStore.getState().interactiveStatus).toBe("awaiting");
  });

  it("等待输入态收到输出批次 → 状态回运行中,呈现条目继续累积", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    const source = await lastSource();
    source.emit({ type: "waitingHint" });

    source.emit({ type: "output", stream: "stdout", chunk: "继续输出" });

    const state = useClassroomStore.getState();
    expect(state.interactiveStatus).toBe("running");
    expect(state.transcript.at(-1)).toEqual({
      kind: "output",
      text: "继续输出",
    });
  });

  it("stderr 批次呈现为 error 条目(stdout/stderr 呈现可区分)", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    const source = await lastSource();

    source.emit({ type: "output", stream: "stderr", chunk: "boom" });

    expect(useClassroomStore.getState().transcript.at(-1)).toEqual({
      kind: "error",
      text: "boom",
    });
  });

  it("stage 元数据事件不改变状态与呈现", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    const source = await lastSource();

    source.emit({ type: "stage", stage: "compile" });

    const state = useClassroomStore.getState();
    expect(state.interactiveStatus).toBe("running");
    expect(state.transcript).toEqual([]);
  });

  it("exit 事件携带失败消息与耗时落位终态结果", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    const source = await lastSource();

    source.emit({
      type: "exit",
      status: "failed",
      message: "bridge_connection_closed",
      durationMs: 77,
    });

    expect(useClassroomStore.getState().runResult).toMatchObject({
      status: "failed",
      message: "bridge_connection_closed",
      durationMs: 77,
    });
  });

  it("error 事件收口:runError 与会话退场并关闭订阅", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    const source = await lastSource();

    source.emit({ type: "error", message: "engine_rejected" });

    const state = useClassroomStore.getState();
    expect(state.runError).toBe(true);
    expect(state.interactiveStatus).toBe("exited");
    expect(state.interactiveSessionId).toBeNull();
    expect(source.closed).toBe(true);
  });
});

describe("store 交互运行编排:提交与终止边界", () => {
  it("会话退场后输入提交 → 拒绝且可重试,不发请求", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    await useClassroomStore.getState().terminateInteractive();
    const callsBefore = postUrls.length;

    const outcome = await useClassroomStore
      .getState()
      .submitInteractiveInput("x");

    expect(outcome).toMatchObject({ ok: false, retryable: true });
    expect(postUrls.length).toBe(callsBefore);
  });

  it("会话退场后终止 → false 且不发终止请求", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    await useClassroomStore.getState().terminateInteractive();
    const termCalls = postUrls.filter((url) =>
      url.endsWith("/run/terminate"),
    ).length;

    const stopped = await useClassroomStore.getState().terminateInteractive();

    expect(stopped).toBe(false);
    expect(
      postUrls.filter((url) => url.endsWith("/run/terminate")),
    ).toHaveLength(termCalls);
  });

  it("输入提交服务端字段错误 → fieldErrors 原样返回(可改后重试)", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    fetchRoutes.runInput = {
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { text: "classroom.error.inputTooLong" },
    };

    const outcome = await useClassroomStore
      .getState()
      .submitInteractiveInput("x");

    expect(outcome).toMatchObject({
      ok: false,
      fieldErrors: { text: "classroom.error.inputTooLong" },
    });
  });

  it("输入提交技术失败 → retryable 标记(不误归字段错误)", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    fetchRoutes.runInput = { ok: false, error: API_ERROR.SAVE_FAILED };

    const outcome = await useClassroomStore
      .getState()
      .submitInteractiveInput("x");

    expect(outcome).toMatchObject({ ok: false, retryable: true });
  });

  it("终止请求失败 → runError 落位、会话退场、返回 false", async () => {
    primeStore();
    await useClassroomStore.getState().runInteractive();
    fetchRoutes.runTerminate = { ok: false, error: API_ERROR.SAVE_FAILED };
    const source = await lastSource();

    const stopped = await useClassroomStore.getState().terminateInteractive();

    expect(stopped).toBe(false);
    const state = useClassroomStore.getState();
    expect(state.runError).toBe(true);
    expect(state.interactiveStatus).toBe("exited");
    expect(state.interactiveSessionId).toBeNull();
    expect(source.closed).toBe(true);
  });

  it("发起会话请求失败 → runError 落位、状态回 idle、不建立订阅", async () => {
    primeStore();
    fetchRoutes.runStart = { ok: false, error: API_ERROR.SAVE_FAILED };

    await useClassroomStore.getState().runInteractive();

    const state = useClassroomStore.getState();
    expect(state.runError).toBe(true);
    expect(state.interactiveStatus).toBe("idle");
    expect(state.interactiveSessionId).toBeNull();
    expect(state.transcript).toEqual([]);
    expect(FakeEventSource.instances).toHaveLength(0);
  });
});
