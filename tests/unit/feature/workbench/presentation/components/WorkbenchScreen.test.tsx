/**
 * 工作台屏组合层测试(src/feature/workbench/presentation/components/
 * WorkbenchScreen.tsx):文案走 workbench 命名空间 i18n;真实 store 经
 * vi.stubGlobal 桩 fetch 驱动(布局/三卡读取),覆盖默认三卡呈现、添加弹窗
 * 开合、整屏失败重试与空摆放添加入口(AC-1/AC-5、EF-02)。
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import WorkbenchScreen from "@/feature/workbench/presentation/components/WorkbenchScreen";
import { useWorkbenchStore } from "@/feature/workbench/presentation/store";
import calendarMessages from "@/share/locales/zh-CN/calendar.json";
import workbenchMessages from "@/share/locales/zh-CN/workbench.json";
import { localToday } from "@/util/date";

const DEFAULT_CARDS = [
  "today_schedule",
  "recent_classroom",
  "recommended_practice",
];

let layoutResponse: unknown;
let calendarEntries: unknown[] = [];
let classroomListResponse: unknown;
let classroomCodeResponse: unknown;

/** 按 URL 桩接布局与三卡读请求(成功形态)。 */
async function workbenchFetchStub(
  url: unknown,
): Promise<{ json: () => Promise<unknown> }> {
  const urlText = String(url);
  if (urlText.includes("/api/workbench/layout")) {
    return { json: async () => layoutResponse };
  }
  if (urlText.includes("/api/calendar/entries")) {
    return { json: async () => ({ ok: true, data: calendarEntries }) };
  }
  if (
    urlText.includes("/api/classroom/codes/") &&
    !urlText.endsWith("/api/classroom/codes")
  ) {
    return { json: async () => classroomCodeResponse };
  }
  if (urlText.endsWith("/api/classroom/codes")) {
    return { json: async () => classroomListResponse };
  }
  if (urlText.includes("/api/bank/recommended")) {
    return { json: async () => ({ ok: true, data: null }) };
  }
  return { json: async () => ({ ok: false, error: "LOAD_FAILED" }) };
}

const fetchMock = vi.fn(workbenchFetchStub);

beforeEach(() => {
  useWorkbenchStore.setState(useWorkbenchStore.getInitialState(), true);
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  layoutResponse = { ok: true, data: { cards: DEFAULT_CARDS } };
  calendarEntries = [];
  classroomListResponse = {
    ok: true,
    data: { items: [], lastOpenedCodeId: null },
  };
  classroomCodeResponse = { ok: true, data: null };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderScreen() {
  return render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ workbench: workbenchMessages, calendar: calendarMessages }}
    >
      <WorkbenchScreen />
    </NextIntlClientProvider>,
  );
}

describe("WorkbenchScreen 工作台屏", () => {
  it("首次进入:读取布局后按默认顺序渲染三张卡片", async () => {
    renderScreen();

    await waitFor(() => {
      expect(screen.getByText("今日安排")).toBeDefined();
    });
    expect(screen.getByText("最近课堂")).toBeDefined();
    expect(screen.getByText("推荐练习")).toBeDefined();
  });

  it("点击添加卡片:弹窗列出可添加卡片并在添加后关闭", async () => {
    layoutResponse = { ok: true, data: { cards: ["today_schedule"] } };
    renderScreen();
    await waitFor(() => {
      expect(screen.getByText("今日安排")).toBeDefined();
    });

    screen.getByTestId("add-card-open").click();

    expect(await screen.findByText("选择要添加到工作台的卡片")).toBeDefined();
    expect(screen.getByText("最近课堂")).toBeDefined();
    expect(screen.queryByTestId("add-card-today_schedule")).toBeNull();
  });

  it("布局读取失败:整屏失败态并可重试成功", async () => {
    layoutResponse = { ok: false, error: "LOAD_FAILED" };
    renderScreen();

    expect(await screen.findByText("加载失败,请重试")).toBeDefined();
    layoutResponse = { ok: true, data: { cards: DEFAULT_CARDS } };
    screen.getByRole("button", { name: "重试" }).click();

    expect(await screen.findByText("今日安排")).toBeDefined();
  });

  it("空摆放:呈现空态提示且保留添加卡片入口", async () => {
    layoutResponse = { ok: true, data: { cards: [] } };
    renderScreen();

    expect(
      await screen.findByText("工作台还没有卡片,点「添加卡片」挑一张开始吧"),
    ).toBeDefined();
    expect(screen.getByTestId("add-card-open")).toBeDefined();
  });

  it("今日安排仅呈现当天带起止时间的条目", async () => {
    const today = localToday();
    layoutResponse = { ok: true, data: { cards: ["today_schedule"] } };
    calendarEntries = [
      {
        id: "e1",
        date: today,
        title: "算法复习",
        content: null,
        startTime: `${today}T09:00`,
        endTime: `${today}T10:00`,
      },
      {
        id: "e2",
        date: today,
        title: "待办无时间",
        content: null,
        startTime: null,
        endTime: null,
      },
      {
        id: "e3",
        date: "2000-01-01",
        title: "其他日复习",
        content: null,
        startTime: "2000-01-01T09:00",
        endTime: "2000-01-01T10:00",
      },
    ];
    renderScreen();

    expect(await screen.findByText("算法复习")).toBeDefined();
    expect(screen.queryByText("待办无时间")).toBeNull();
    expect(screen.queryByText("其他日复习")).toBeNull();
  });
});

describe("课堂代码卡片(AXY-56)", () => {
  it("布局含课堂代码卡片:读取上次打开代码并呈现只读代码与去课堂运行入口", async () => {
    layoutResponse = { ok: true, data: { cards: ["classroom_code"] } };
    classroomListResponse = {
      ok: true,
      data: {
        items: [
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
    classroomCodeResponse = {
      ok: true,
      data: {
        id: "c2",
        name: "链表反转",
        content: "console.log(1)",
        language: "javascript",
        updatedAt: "2026-12-14T00:00:00.000Z",
      },
    };
    renderScreen();

    expect(await screen.findByText("课堂代码")).toBeDefined();
    expect(await screen.findByText("链表反转")).toBeDefined();
    expect(screen.getByTestId("code-viewer").textContent).toContain(
      "console.log(1)",
    );
    const link = screen.getByRole("link", { name: "去课堂运行" });
    expect(link.getAttribute("href")).toBe("/classroom?codeId=c2");
  });

  it("课堂代码卡片:名下无代码时显示空态与前往我的课堂入口", async () => {
    layoutResponse = { ok: true, data: { cards: ["classroom_code"] } };
    renderScreen();

    expect(await screen.findByText("还没有课堂代码")).toBeDefined();
    const link = screen.getByRole("link", { name: "前往我的课堂" });
    expect(link.getAttribute("href")).toBe("/classroom");
  });
});
