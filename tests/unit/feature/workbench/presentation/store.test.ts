/**
 * 工作台 store 单测(src/feature/workbench/presentation/store.ts):
 * fetch 经 vi.stubGlobal 桩接;每例前重置模块单例。覆盖布局读取/失败、
 * 卡片管理(添加/移除/上下移即时生效与保存)、保存失败保留本地与重试、
 * 快速连续保存串行合并、三卡独立读取成功/空/失败(AC-1/5/6、EF-02~04)。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useWorkbenchStore } from "@/feature/workbench/presentation/store";

let layoutGetResponse: unknown;
let layoutPutResponse: unknown;
let calendarResponse: unknown;
let classroomResponse: unknown;
let classroomCodeResponse: unknown;
let bankRecommendedResponse: unknown;
const putBodies: unknown[] = [];

async function workbenchFetchStub(
  url: unknown,
  init?: RequestInit,
): Promise<{ json: () => Promise<unknown> }> {
  const urlText = String(url);
  if (urlText.includes("/api/workbench/layout")) {
    if (init?.method === "PUT") {
      putBodies.push(JSON.parse(String(init.body)));
      return { json: async () => layoutPutResponse };
    }
    return { json: async () => layoutGetResponse };
  }
  if (urlText.includes("/api/calendar/entries")) {
    return { json: async () => calendarResponse };
  }
  if (
    urlText.includes("/api/classroom/codes/") &&
    !urlText.endsWith("/api/classroom/codes")
  ) {
    return { json: async () => classroomCodeResponse };
  }
  if (urlText.endsWith("/api/classroom/codes")) {
    return { json: async () => classroomResponse };
  }
  if (urlText.includes("/api/bank/recommended")) {
    return { json: async () => bankRecommendedResponse };
  }
  return { json: async () => ({ ok: false, error: "LOAD_FAILED" }) };
}

const fetchMock = vi.fn(workbenchFetchStub);

const DEFAULT_CARDS = [
  "today_schedule",
  "recent_classroom",
  "recommended_practice",
];

beforeEach(() => {
  useWorkbenchStore.setState(useWorkbenchStore.getInitialState(), true);
  putBodies.length = 0;
  fetchMock.mockReset();
  fetchMock.mockImplementation(workbenchFetchStub);
  vi.stubGlobal("fetch", fetchMock);
  layoutGetResponse = { ok: true, data: { cards: DEFAULT_CARDS } };
  layoutPutResponse = { ok: true };
  calendarResponse = { ok: true, data: [] };
  classroomResponse = {
    ok: true,
    data: { items: [], lastOpenedCodeId: null },
  };
  classroomCodeResponse = { ok: true, data: null };
  bankRecommendedResponse = { ok: true, data: null };
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("hydrateLayout 布局读取", () => {
  it("成功:落保存的有序卡片列表并清加载/失败态", async () => {
    layoutGetResponse = {
      ok: true,
      data: { cards: ["recent_classroom", "today_schedule"] },
    };

    await useWorkbenchStore.getState().hydrateLayout();

    const state = useWorkbenchStore.getState();
    expect(state.cards).toEqual(["recent_classroom", "today_schedule"]);
    expect(state.layoutLoading).toBe(false);
    expect(state.layoutError).toBe(false);
  });

  it("失败:置整屏失败态且卡片保持未装载", async () => {
    layoutGetResponse = { ok: false, error: "LOAD_FAILED" };

    await useWorkbenchStore.getState().hydrateLayout();

    const state = useWorkbenchStore.getState();
    expect(state.layoutError).toBe(true);
    expect(state.cards).toBeNull();
  });
});

describe("卡片管理即时生效与保存", () => {
  it("添加卡片:未在列表则追加到末尾并保存完整列表", async () => {
    useWorkbenchStore.setState({ cards: ["today_schedule"] });

    await useWorkbenchStore.getState().addCard("recent_classroom");

    expect(useWorkbenchStore.getState().cards).toEqual([
      "today_schedule",
      "recent_classroom",
    ]);
    expect(putBodies).toEqual([
      { cards: ["today_schedule", "recent_classroom"] },
    ]);
  });

  it("移除卡片:立即移除并保存剩余列表", async () => {
    useWorkbenchStore.setState({
      cards: ["today_schedule", "recent_classroom"],
    });

    await useWorkbenchStore.getState().removeCard("today_schedule");

    expect(useWorkbenchStore.getState().cards).toEqual(["recent_classroom"]);
    expect(putBodies).toEqual([{ cards: ["recent_classroom"] }]);
  });

  it("上移卡片:与上一张交换位置并保存新顺序", async () => {
    useWorkbenchStore.setState({
      cards: ["today_schedule", "recent_classroom", "recommended_practice"],
    });

    await useWorkbenchStore.getState().moveCard("recommended_practice", "up");

    expect(useWorkbenchStore.getState().cards).toEqual([
      "today_schedule",
      "recommended_practice",
      "recent_classroom",
    ]);
    expect(putBodies).toEqual([
      {
        cards: ["today_schedule", "recommended_practice", "recent_classroom"],
      },
    ]);
  });

  it("保存失败:保留本地即时布局并置保存失败态", async () => {
    useWorkbenchStore.setState({ cards: ["today_schedule"] });
    layoutPutResponse = { ok: false, error: "SAVE_FAILED" };

    await useWorkbenchStore.getState().addCard("recent_classroom");

    const state = useWorkbenchStore.getState();
    expect(state.cards).toEqual(["today_schedule", "recent_classroom"]);
    expect(state.saveError).toBe(true);
  });

  it("重试保存:重发当前本地布局,成功后清保存失败态", async () => {
    useWorkbenchStore.setState({
      cards: ["today_schedule"],
      saveError: true,
    });

    await useWorkbenchStore.getState().retrySave();

    expect(useWorkbenchStore.getState().saveError).toBe(false);
    expect(putBodies).toEqual([{ cards: ["today_schedule"] }]);
  });

  it("快速连续变更:保存在途时合并最新快照,最终保存最新列表", async () => {
    useWorkbenchStore.setState({ cards: ["today_schedule"] });
    let releaseFirst!: (body: unknown) => void;
    const firstGate = new Promise<unknown>((resolve) => {
      releaseFirst = resolve;
    });
    let putCallCount = 0;
    fetchMock.mockImplementation(async (url, init) => {
      if (init?.method === "PUT") {
        putCallCount += 1;
        putBodies.push(JSON.parse(String(init.body)));
        if (putCallCount === 1) {
          return { json: () => firstGate };
        }
      }
      return { json: async () => ({ ok: true }) };
    });

    const first = useWorkbenchStore.getState().addCard("recent_classroom");
    const second = useWorkbenchStore.getState().addCard("recommended_practice");
    await Promise.resolve();
    expect(putCallCount).toBe(1);
    releaseFirst({ ok: true });
    await Promise.all([first, second]);

    expect(putBodies).toEqual([
      { cards: ["today_schedule", "recent_classroom"] },
      {
        cards: ["today_schedule", "recent_classroom", "recommended_practice"],
      },
    ]);
    expect(useWorkbenchStore.getState().cards).toEqual([
      "today_schedule",
      "recent_classroom",
      "recommended_practice",
    ]);
  });
});

describe("三卡独立数据读取", () => {
  it("今日安排读取成功:落 ready 与周条目", async () => {
    const entries = [
      {
        id: "e1",
        date: "2026-12-14",
        title: "算法复习",
        content: null,
        startTime: "2026-12-14T09:00",
        endTime: "2026-12-14T10:00",
      },
    ];
    calendarResponse = { ok: true, data: entries };

    await useWorkbenchStore.getState().loadTodayCard("2026-12-14");

    expect(useWorkbenchStore.getState().today).toEqual({
      status: "ready",
      entries,
    });
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      "/api/calendar/entries?week=2026-12-14",
    );
  });

  it("今日安排读取失败:落 error 且条目为空", async () => {
    calendarResponse = { ok: false, error: "LOAD_FAILED" };

    await useWorkbenchStore.getState().loadTodayCard("2026-12-14");

    expect(useWorkbenchStore.getState().today).toEqual({
      status: "error",
      entries: [],
    });
  });

  it("最近课堂:上次打开指针有效时取该份名称与语言", async () => {
    classroomResponse = {
      ok: true,
      data: {
        items: [
          {
            id: "c1",
            name: "排序练习",
            language: "python",
            updatedAt: "2026-12-13T00:00:00.000Z",
          },
          {
            id: "c2",
            name: "链表反转",
            language: "javascript",
            updatedAt: "2026-12-14T00:00:00.000Z",
          },
        ],
        lastOpenedCodeId: "c2",
      },
    };

    await useWorkbenchStore.getState().loadRecentClassroom();

    expect(useWorkbenchStore.getState().recentClassroom).toEqual({
      status: "ready",
      codeName: "链表反转",
      language: "javascript",
    });
  });

  it("最近课堂:上次打开指针无效时回落首份,空列表为空态", async () => {
    classroomResponse = {
      ok: true,
      data: {
        items: [
          {
            id: "c1",
            name: "排序练习",
            language: "python",
            updatedAt: "2026-12-13T00:00:00.000Z",
          },
        ],
        lastOpenedCodeId: "missing",
      },
    };
    await useWorkbenchStore.getState().loadRecentClassroom();
    expect(useWorkbenchStore.getState().recentClassroom).toEqual({
      status: "ready",
      codeName: "排序练习",
      language: "python",
    });

    classroomResponse = {
      ok: true,
      data: { items: [], lastOpenedCodeId: null },
    };
    await useWorkbenchStore.getState().loadRecentClassroom();
    expect(useWorkbenchStore.getState().recentClassroom).toEqual({
      status: "ready",
      codeName: null,
      language: null,
    });
  });

  it("最近课堂读取失败:落 error", async () => {
    classroomResponse = { ok: false, error: "LOAD_FAILED" };

    await useWorkbenchStore.getState().loadRecentClassroom();

    expect(useWorkbenchStore.getState().recentClassroom.status).toBe("error");
  });

  it("推荐练习读取成功:落推荐科目与章节", async () => {
    bankRecommendedResponse = {
      ok: true,
      data: { subject: "计算机网络", chapter: "第三章" },
    };

    await useWorkbenchStore.getState().loadRecommendedPractice();

    expect(useWorkbenchStore.getState().recommendedPractice).toEqual({
      status: "ready",
      recommendation: { subject: "计算机网络", chapter: "第三章" },
    });
  });

  it("推荐练习题库为空:落 ready 且推荐为 null(空态)", async () => {
    bankRecommendedResponse = { ok: true, data: null };

    await useWorkbenchStore.getState().loadRecommendedPractice();

    expect(useWorkbenchStore.getState().recommendedPractice).toEqual({
      status: "ready",
      recommendation: null,
    });
  });

  it("推荐练习读取失败:落 error", async () => {
    bankRecommendedResponse = { ok: false, error: "LOAD_FAILED" };

    await useWorkbenchStore.getState().loadRecommendedPractice();

    expect(useWorkbenchStore.getState().recommendedPractice.status).toBe(
      "error",
    );
  });
});

describe("课堂代码卡片读取(AXY-56)", () => {
  const listItem = (id: string, name: string) => ({
    id,
    name,
    language: "python",
    updatedAt: "2026-12-14T00:00:00.000Z",
  });

  const codeView = (id: string, name: string, content: string) => ({
    id,
    name,
    content,
    language: "javascript",
    updatedAt: "2026-12-14T00:00:00.000Z",
  });

  it("成功:按上次打开指针取按份内容并落 ready 视图", async () => {
    classroomResponse = {
      ok: true,
      data: {
        items: [listItem("c1", "排序练习"), listItem("c2", "链表反转")],
        lastOpenedCodeId: "c2",
      },
    };
    classroomCodeResponse = {
      ok: true,
      data: codeView("c2", "链表反转", "console.log(1)"),
    };

    await useWorkbenchStore.getState().loadClassroomCodeCard();

    expect(useWorkbenchStore.getState().classroomCode).toEqual({
      status: "ready",
      code: codeView("c2", "链表反转", "console.log(1)"),
    });
    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls.some((url) => url.endsWith("/api/classroom/codes/c2"))).toBe(
      true,
    );
  });

  it("上次打开指针无效:回落列表首份并按份读取", async () => {
    classroomResponse = {
      ok: true,
      data: {
        items: [listItem("c1", "排序练习")],
        lastOpenedCodeId: "missing",
      },
    };
    classroomCodeResponse = {
      ok: true,
      data: { ...codeView("c1", "排序练习", "x=1"), language: "python" },
    };

    await useWorkbenchStore.getState().loadClassroomCodeCard();

    expect(useWorkbenchStore.getState().classroomCode).toEqual({
      status: "ready",
      code: { ...codeView("c1", "排序练习", "x=1"), language: "python" },
    });
  });

  it("名下无代码:落 ready 且 code 为 null(空态),不请求按份端点", async () => {
    classroomResponse = {
      ok: true,
      data: { items: [], lastOpenedCodeId: null },
    };

    await useWorkbenchStore.getState().loadClassroomCodeCard();

    expect(useWorkbenchStore.getState().classroomCode).toEqual({
      status: "ready",
      code: null,
    });
    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(
      urls.some(
        (url) =>
          url.includes("/api/classroom/codes/") &&
          !url.endsWith("/api/classroom/codes"),
      ),
    ).toBe(false);
  });

  it("列表读取失败:落 error 且 code 为 null", async () => {
    classroomResponse = { ok: false, error: "LOAD_FAILED" };

    await useWorkbenchStore.getState().loadClassroomCodeCard();

    expect(useWorkbenchStore.getState().classroomCode).toEqual({
      status: "error",
      code: null,
    });
  });

  it("按份读取失败:落 error 且 code 为 null", async () => {
    classroomResponse = {
      ok: true,
      data: {
        items: [listItem("c1", "排序练习")],
        lastOpenedCodeId: "c1",
      },
    };
    classroomCodeResponse = { ok: false, error: "LOAD_FAILED" };

    await useWorkbenchStore.getState().loadClassroomCodeCard();

    expect(useWorkbenchStore.getState().classroomCode).toEqual({
      status: "error",
      code: null,
    });
  });

  it("并发重读:仅采用最新一次请求结果,旧响应后到不覆盖", async () => {
    classroomResponse = {
      ok: true,
      data: {
        items: [listItem("c1", "排序练习")],
        lastOpenedCodeId: "c1",
      },
    };
    let releaseFirst!: (body: unknown) => void;
    const firstGate = new Promise<unknown>((resolve) => {
      releaseFirst = resolve;
    });
    let detailCalls = 0;
    fetchMock.mockImplementation(async (url) => {
      const urlText = String(url);
      if (
        urlText.includes("/api/classroom/codes/") &&
        !urlText.endsWith("/api/classroom/codes")
      ) {
        detailCalls += 1;
        if (detailCalls === 1) {
          return { json: () => firstGate };
        }
        return {
          json: async () => ({
            ok: true,
            data: codeView("c1", "排序练习", "new-content"),
          }),
        };
      }
      if (urlText.endsWith("/api/classroom/codes")) {
        return { json: async () => classroomResponse };
      }
      return { json: async () => ({ ok: false, error: "LOAD_FAILED" }) };
    });

    const first = useWorkbenchStore.getState().loadClassroomCodeCard();
    await Promise.resolve();
    const second = useWorkbenchStore.getState().loadClassroomCodeCard();
    await second;
    releaseFirst({
      ok: true,
      data: codeView("c1", "排序练习", "old-content"),
    });
    await first;

    expect(useWorkbenchStore.getState().classroomCode).toEqual({
      status: "ready",
      code: codeView("c1", "排序练习", "new-content"),
    });
  });
});
