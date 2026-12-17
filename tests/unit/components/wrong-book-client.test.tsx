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

describe("WrongReviewCard 全形态陈列(AXY-47 突变补强)", () => {
  function renderCard(record: PracticeWrongRecordView) {
    return render(
      <NextIntlClientProvider
        locale="zh-CN"
        messages={{ practice: practiceMessages }}
      >
        <WrongReviewCard record={record} />
      </NextIntlClientProvider>,
    );
  }

  it("客观形态:客观题标签+答错徽标,展开呈现选项字母与对照标注", () => {
    renderCard(
      recordOf({
        options: ["四层", "七层", "五层"],
        userAnswer: "四层",
        answer: "七层",
      }),
    );

    expect(screen.getByText("客观题")).toBeDefined();
    expect(screen.getByText("答错")).toBeDefined();
    expect(screen.queryByText("我的作答")).toBeNull();

    fireEvent.click(screen.getByTestId("wrong-review-card"));

    expect(screen.getByText("A")).toBeDefined();
    expect(screen.getByText("B")).toBeDefined();
    expect(screen.getByText("C")).toBeDefined();
    const mine = screen.getAllByText("我的作答");
    expect(mine).toHaveLength(1);
    const correct = screen.getAllByText("正确答案");
    expect(correct).toHaveLength(1);
  });

  it("自己的作答即正确答案时:只标注我的作答,不重复标正确答案", () => {
    renderCard(
      recordOf({
        options: ["四层", "七层"],
        userAnswer: "七层",
        answer: "七层",
      }),
    );
    fireEvent.click(screen.getByTestId("wrong-review-card"));
    expect(screen.getAllByText("我的作答")).toHaveLength(1);
    expect(screen.queryByText("正确答案")).toBeNull();
  });

  it("主观形态:主观题标签,展开呈现作答/要点/AI 判定区块(BR-05)", () => {
    renderCard(
      recordOf({
        questionType: "short_answer",
        options: null,
        keyPoints: ["要点一", "要点二"],
        aiResult: "partial",
        missedKeyPoints: ["要点三"],
        userAnswer: "答了要点一",
        answer: "要点一;要点二",
      }),
    );

    expect(screen.getByText("主观题")).toBeDefined();
    expect(screen.getByText("未答全")).toBeDefined();

    fireEvent.click(screen.getByTestId("wrong-review-card"));

    expect(screen.getByText("答了要点一")).toBeDefined();
    expect(screen.getByText("要点一;要点二")).toBeDefined();
    expect(screen.getByText("要点三")).toBeDefined();
    expect(screen.getByText("AI 判定:未答全")).toBeDefined();
  });

  it("主观要点缺失 → 以标准答案兜底(keyPoints ?? answer 单点)", () => {
    renderCard(
      recordOf({
        questionType: "short_answer",
        options: null,
        keyPoints: null,
        aiResult: "wrong",
        missedKeyPoints: null,
      }),
    );
    fireEvent.click(screen.getByTestId("wrong-review-card"));
    expect(screen.getByText("七层")).toBeDefined();
    expect(screen.queryByText("AI 判定:未答全")).toBeDefined();
  });

  it("键盘 Enter/Space 切换展开,aria-expanded 翻转", () => {
    renderCard(recordOf());
    const card = screen.getByTestId("wrong-review-card");
    expect(card.getAttribute("aria-expanded")).toBe("false");

    fireEvent.keyDown(card, { key: "Enter" });
    expect(card.getAttribute("aria-expanded")).toBe("true");

    fireEvent.keyDown(card, { key: " " });
    expect(card.getAttribute("aria-expanded")).toBe("false");
  });

  it("展开/收起往返:再次点击收起详情(BR-04 折叠语义)", () => {
    renderCard(recordOf());
    const card = screen.getByTestId("wrong-review-card");
    fireEvent.click(card);
    expect(screen.getByText("我的作答")).toBeDefined();
    fireEvent.click(card);
    expect(screen.queryByText("我的作答")).toBeNull();
  });
});

describe("WrongBookClient 组合层补强(AXY-47 突变补强)", () => {
  it("页头总数与分页信息渲染,第 1 页上一页禁用,hasMore=false 下一页禁用", async () => {
    fetchWrongRecordsMock.mockResolvedValue(
      bookViewOf({ records: [recordOf()], total: 1, hasMore: false }),
    );
    fetchWrongStatsMock.mockResolvedValue({
      ok: true,
      data: { items: [{ chapter: "第三章", count: 1 }] },
    } as { ok: true; data: PracticeWrongStatsView });

    renderWrongBook();

    await waitFor(() => {
      expect(screen.getByTestId("wrong-review-card")).toBeDefined();
    });
    expect(screen.getByTestId("wrong-book-page").textContent).toContain(
      "错题本",
    );
    expect(screen.getByTestId("wrong-book-page").textContent).toContain(
      "共 1 条错题",
    );
    expect(screen.getByTestId("wrong-book-page").textContent).toContain(
      "第 1 页",
    );
    expect(
      (screen.getByTestId("wrong-book-prev") as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByTestId("wrong-book-next") as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.getByTestId("wrong-book-page").textContent).toContain(
      "薄弱点分布",
    );
    expect(screen.getByTestId("wrong-book-page").textContent).toContain(
      "错题清单",
    );
    expect(screen.getByTestId("wrong-book-page").textContent).toContain("1 题");
  });

  it("分布失败:分布区块落失败文案,清单区仍渲染卡片(X-2)", async () => {
    fetchWrongRecordsMock.mockResolvedValue(
      bookViewOf({ records: [recordOf()], total: 1 }),
    );
    fetchWrongStatsMock.mockRejectedValue(new Error("stats down"));

    renderWrongBook();

    await waitFor(() => {
      expect(screen.getByTestId("wrong-review-card")).toBeDefined();
    });
    expect(screen.getByTestId("wrong-stats").textContent).toContain(
      "统计数据未返回,请重试",
    );
  });

  it("hasMore=true 时下一页可用,点击携带 page+1(E-3)", async () => {
    fetchWrongRecordsMock
      .mockResolvedValueOnce(
        bookViewOf({ records: [recordOf()], total: 25, hasMore: true }),
      )
      .mockResolvedValueOnce(
        bookViewOf({
          records: [recordOf()],
          page: 2,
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
    expect(
      (screen.getByTestId("wrong-book-next") as HTMLButtonElement).disabled,
    ).toBe(false);
    fireEvent.click(screen.getByTestId("wrong-book-next"));
    await waitFor(() => {
      expect(fetchWrongRecordsMock).toHaveBeenLastCalledWith(2);
      expect(screen.getByTestId("wrong-book-page").textContent).toContain(
        "第 2 页",
      );
    });
  });
});
