/**
 * 错题本业务数据客户端持有层单测(AXY-47):mock 请求层(单测纪律分层
 * mock 边界——请求层桩接,真实 store),断言装载编排/竞态守卫/失败双路/
 * 分布独立落态。场景对照 design 场景表(E-3 竞态、X-1/X-2 失败态)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useWrongBookStore } from "@/feature/practice/presentation/wrong-book-store";
import type {
  PracticeWrongBookView,
  PracticeWrongStatsView,
} from "@/feature/practice/validation";

const { fetchWrongRecordsMock, fetchWrongStatsMock } = vi.hoisted(() => ({
  fetchWrongRecordsMock: vi.fn(),
  fetchWrongStatsMock: vi.fn(),
}));

vi.mock("@/feature/practice/requests", () => ({
  fetchWrongRecords: fetchWrongRecordsMock,
  fetchWrongStats: fetchWrongStatsMock,
}));

import { fetchWrongRecords } from "@/feature/practice/requests";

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

beforeEach(() => {
  vi.clearAllMocks();
  useWrongBookStore.setState({
    status: "loading",
    records: [],
    page: 1,
    pageSize: 20,
    total: 0,
    hasMore: false,
    stats: [],
    statsStatus: "loading",
  });
});

describe("wrong-book-store.load(进页装载)", () => {
  it("成功回执 → 清单与分布逐字段落置,ready 态", async () => {
    fetchWrongRecordsMock.mockResolvedValue(
      bookViewOf({
        records: [],
        page: 1,
        pageSize: 20,
        total: 3,
        hasMore: false,
      }),
    );
    fetchWrongStatsMock.mockResolvedValue({
      ok: true,
      data: { items: [{ chapter: "第一章", count: 3 }] },
    } as { ok: true; data: PracticeWrongStatsView });

    await useWrongBookStore.getState().load();

    expect(fetchWrongRecordsMock).toHaveBeenCalledWith(1);
    expect(fetchWrongStatsMock).toHaveBeenCalledTimes(1);
    const state = useWrongBookStore.getState();
    expect(state.status).toBe("empty");
    expect(state.total).toBe(3);
    expect(state.statsStatus).toBe("ready");
    expect(state.stats).toEqual([{ chapter: "第一章", count: 3 }]);
  });

  it("非空清单 → ready 态(E-1)", async () => {
    fetchWrongRecordsMock.mockResolvedValue(
      bookViewOf({ records: [{ id: "r1" } as never], total: 1 }),
    );
    fetchWrongStatsMock.mockResolvedValue({
      ok: true,
      data: { items: [] },
    } as { ok: true; data: PracticeWrongStatsView });

    await useWrongBookStore.getState().load();

    expect(useWrongBookStore.getState().status).toBe("ready");
  });

  it("回执失败臂({ok:false})→ error 落态(X-1)", async () => {
    fetchWrongRecordsMock.mockResolvedValue({ ok: false } as never);
    fetchWrongStatsMock.mockResolvedValue({
      ok: true,
      data: { items: [] },
    } as { ok: true; data: PracticeWrongStatsView });

    await useWrongBookStore.getState().load();

    expect(useWrongBookStore.getState().status).toBe("error");
  });

  it("请求抛错(网络失败)→ error 落态(X-1 双路)", async () => {
    fetchWrongRecordsMock.mockRejectedValue(new Error("network down"));
    fetchWrongStatsMock.mockResolvedValue({
      ok: true,
      data: { items: [] },
    } as { ok: true; data: PracticeWrongStatsView });

    await expect(useWrongBookStore.getState().load()).resolves.toBeUndefined();
    expect(useWrongBookStore.getState().status).toBe("error");
  });

  it("分布失败臂仅落 statsStatus,清单不牵连(X-2 区块级独立)", async () => {
    fetchWrongRecordsMock.mockResolvedValue(
      bookViewOf({ records: [{ id: "r1" } as never], total: 1 }),
    );
    fetchWrongStatsMock.mockResolvedValue({ ok: false } as never);

    await useWrongBookStore.getState().load();

    const state = useWrongBookStore.getState();
    expect(state.status).toBe("ready");
    expect(state.statsStatus).toBe("error");
  });

  it("分布抛错 → statsStatus=error,清单不牵连(X-2)", async () => {
    fetchWrongRecordsMock.mockResolvedValue(
      bookViewOf({ records: [{ id: "r1" } as never], total: 1 }),
    );
    fetchWrongStatsMock.mockRejectedValue(new Error("stats down"));

    await useWrongBookStore.getState().load();

    const state = useWrongBookStore.getState();
    expect(state.status).toBe("ready");
    expect(state.statsStatus).toBe("error");
  });
});

describe("wrong-book-store.changePage(翻页竞态守卫,E-3)", () => {
  it("以入参页码重取清单,落置 page/total/hasMore", async () => {
    fetchWrongRecordsMock.mockResolvedValue(
      bookViewOf({ page: 2, total: 25, hasMore: true }),
    );
    await useWrongBookStore.getState().changePage(2);

    expect(fetchWrongRecordsMock).toHaveBeenCalledWith(2);
    const state = useWrongBookStore.getState();
    expect(state.page).toBe(2);
    expect(state.total).toBe(25);
    expect(state.hasMore).toBe(true);
  });

  it("快速翻页:过期回执丢弃,以最后请求为准(E-3)", async () => {
    let resolveSecond: (v: unknown) => void = () => {};
    let resolveFirst: (v: unknown) => void = () => {};
    fetchWrongRecordsMock
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve;
          }),
      );

    const first = useWrongBookStore.getState().changePage(2);
    const second = useWrongBookStore.getState().changePage(3);

    resolveSecond(
      bookViewOf({ page: 3, records: [{ id: "p3" } as never], total: 40 }),
    );
    await second;
    resolveFirst(bookViewOf({ page: 2, total: 25 }));
    await first;

    const state = useWrongBookStore.getState();
    expect(state.page).toBe(3);
    expect(state.total).toBe(40);
    expect(state.records).toEqual([{ id: "p3" }]);
    expect(useWrongBookStore.getState().status).toBe("ready");
  });

  it("翻页回执失败臂 → error 落态(X-1)", async () => {
    fetchWrongRecordsMock.mockResolvedValue({ ok: false } as never);
    await useWrongBookStore.getState().changePage(2);
    expect(useWrongBookStore.getState().status).toBe("error");
  });
});

describe("wrong-book-store.retry(失败重试,X-1)", () => {
  it("重试回到第 1 页重新装载清单与分布", async () => {
    useWrongBookStore.setState({ status: "error", page: 2 });
    fetchWrongRecordsMock.mockResolvedValue(
      bookViewOf({ records: [{ id: "r1" } as never], total: 1 }),
    );
    fetchWrongStatsMock.mockResolvedValue({
      ok: true,
      data: { items: [] },
    } as { ok: true; data: PracticeWrongStatsView });

    await useWrongBookStore.getState().retry();

    expect(fetchWrongRecordsMock).toHaveBeenCalledWith(1);
    const state = useWrongBookStore.getState();
    expect(state.status).toBe("ready");
    expect(state.statsStatus).toBe("ready");
  });

  it("retry 经 load 装载(与进页同一编排)", async () => {
    fetchWrongRecordsMock.mockResolvedValue(bookViewOf());
    fetchWrongStatsMock.mockResolvedValue({
      ok: true,
      data: { items: [] },
    } as { ok: true; data: PracticeWrongStatsView });

    await useWrongBookStore.getState().retry();

    expect(fetchWrongRecords).toHaveBeenCalledWith(1);
  });
});
