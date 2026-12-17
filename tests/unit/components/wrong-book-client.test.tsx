/**
 * 错题本客户端组合层交互测试(AXY-47):mock 请求层(单测纪律分层 mock
 * 边界——请求层桩接,真实 store 与组件),断言数据渲染/空态/失败态/
 * 卡片展开/翻页。场景对照 design 场景表(E-1/E-2/E-3/E-4/X-1/X-2)。
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import { useWrongBookStore } from "@/feature/practice/presentation/wrong-book-store";
import WrongBookClient from "@/feature/practice/presentation/components/wrong-book/WrongBookClient";
import WrongReviewCard from "@/feature/practice/presentation/components/wrong-book/WrongReviewCard";
import practiceMessages from "@/share/locales/zh-CN/practice.json";
import type {
  PracticeWrongBookView,
  PracticeWrongStatsView,
  PracticeWrongRecordView,
} from "@/feature/practice/validation";

const { fetchWrongRecordsMock, fetchWrongStatsMock } = vi.hoisted(() => ({
  fetchWrongRecordsMock: vi.fn(),
  fetchWrongStatsMock: vi.fn(),
}));

vi.mock("@/feature/practice/requests", () => ({
  fetchWrongRecords: fetchWrongRecordsMock,
  fetchWrongStats: fetchWrongStatsMock,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

beforeEach(() => {
  useWrongBookStore.setState({
    status: "loading",
    records: [],
    page: 1,
    total: 0,
    hasMore: false,
    stats: [],
    statsStatus: "loading",
  });
});

function recordOf(
  overrides: Partial<PracticeWrongRecordView> = {},
): PracticeWrongRecordView {
  return {
    id: crypto.randomUUID(),
    questionType: "choice",
    stem: "OSI 参考模型共分为几层?",
    options: ["四层", "七层"],
    keyPoints: null,
    aiResult: null,
    missedKeyPoints: null,
    answer: "七层",
    userAnswer: "四层",
    subject: "计算机网络",
    chapter: "第三章",
    createdAt: "2026-12-18T00:00:00.000Z",
    ...overrides,
  };
}

function bookViewOf(overrides: Partial<PracticeWrongBookView> = {}): {
  ok: true;
  data: PracticeWrongBookView;
} {
  return {
    ok: true,
    data: {
      records: [],
      page: 1,
      pageSize: 20,
      total: 0,
      hasMore: false,
      ...overrides,
    },
  };
}

function renderWrongBook() {
  return render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ practice: practiceMessages }}
    >
      <WrongBookClient />
    </NextIntlClientProvider>,
  );
}

describe("WrongBookClient(tests/unit/components)", () => {
  it("基本流【E-1】:装载后渲染错题卡片与分布列表", async () => {
    fetchWrongRecordsMock.mockResolvedValue(
      bookViewOf({
        records: [recordOf()],
        total: 1,
      }),
    );
    fetchWrongStatsMock.mockResolvedValue({
      ok: true,
      data: { items: [{ chapter: "第三章", count: 1 }] },
    } as { ok: true; data: PracticeWrongStatsView });

    renderWrongBook();

    await waitFor(() => {
      expect(screen.getAllByTestId("wrong-review-card")).toHaveLength(1);
    });
    expect(screen.getByTestId("wrong-stats-item").textContent).toContain(
      "第三章",
    );
  });

  it("空态【E-2/AC-4】:清单与分布同空时呈现暂无错题,不报错", async () => {
    fetchWrongRecordsMock.mockResolvedValue(bookViewOf());
    fetchWrongStatsMock.mockResolvedValue({
      ok: true,
      data: { items: [] },
    } as { ok: true; data: PracticeWrongStatsView });

    renderWrongBook();

    await waitFor(() => {
      expect(screen.getByText("暂无错题,先去刷几轮练习吧")).toBeDefined();
    });
  });

  it("失败态与重试【X-1/X-2/AC-5】:请求失败呈现重试,点击后重新装载", async () => {
    fetchWrongRecordsMock.mockRejectedValue(new Error("network down"));
    fetchWrongStatsMock.mockResolvedValue({
      ok: true,
      data: { items: [] },
    } as { ok: true; data: PracticeWrongStatsView });

    renderWrongBook();

    await waitFor(() => {
      expect(screen.getByTestId("wrong-book-retry")).toBeDefined();
    });
    fetchWrongRecordsMock.mockResolvedValue(bookViewOf());
    fireEvent.click(screen.getByTestId("wrong-book-retry"));
    await waitFor(() => {
      expect(fetchWrongRecordsMock).toHaveBeenCalledTimes(2);
    });
  });

  it("翻页【E-3】:点击下一页以 page=2 重新装载清单", async () => {
    fetchWrongRecordsMock.mockResolvedValue(
      bookViewOf({
        records: [recordOf()],
        total: 25,
        hasMore: true,
      }),
    );
    fetchWrongStatsMock.mockResolvedValue({
      ok: true,
      data: { items: [] },
    } as { ok: true; data: PracticeWrongStatsView });

    renderWrongBook();

    await waitFor(() => {
      expect(screen.getByTestId("wrong-book-next")).toBeDefined();
    });
    fireEvent.click(screen.getByTestId("wrong-book-next"));
    await waitFor(() => {
      expect(fetchWrongRecordsMock).toHaveBeenLastCalledWith(2);
    });
  });

  it("回看卡展开【E-4/BR-04】:点击头部行呈现快照对照详情", () => {
    render(
      <NextIntlClientProvider
        locale="zh-CN"
        messages={{ practice: practiceMessages }}
      >
        <WrongReviewCard record={recordOf()} />
      </NextIntlClientProvider>,
    );

    expect(screen.queryByText("我的作答")).toBeNull();
    fireEvent.click(screen.getByTestId("wrong-review-card"));
    expect(screen.getByText("我的作答")).toBeDefined();
    expect(screen.getByText("正确答案")).toBeDefined();
  });
});
