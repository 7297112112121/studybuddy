/**
 * PlanView 组合层组件测试(组件轨):mock usePlanStore(选择器订阅形状,
 * vi.hoisted 供按例改写),真 zh-CN 文案渲染,证空计划引导、成员条目陈列
 * 与动作接线;模块未落地,预期全红。
 */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { storeState, usePlanStoreMock } = vi.hoisted(() => {
  const storeState = { current: {} as Record<string, unknown> };
  const usePlanStoreMock = Object.assign(
    vi.fn((selector: (s: Record<string, unknown>) => unknown) =>
      selector(storeState.current),
    ),
    { getState: vi.fn(() => storeState.current) },
  );
  return { storeState, usePlanStoreMock };
});

vi.mock("@/feature/plan/presentation/store", () => ({
  usePlanStore: usePlanStoreMock,
}));

import { PlanView } from "@/feature/plan/presentation/components/PlanView";
import planMessages from "@/share/locales/zh-CN/plan.json";

afterEach(cleanup);

const VIEW = {
  plan: {
    id: "p1",
    name: "高数一轮",
    range: { start: "2026-12-14", end: "2026-12-20" },
  },
  entries: [
    {
      id: "e1",
      date: "2026-12-14",
      title: "章节习题第一轮",
      content: null,
      startTime: "2026-12-14T09:30",
      endTime: "2026-12-14T10:30",
      orderValue: null,
    },
  ],
};

beforeEach(() => {
  storeState.current = {
    plans: [{ id: "p1", name: "高数一轮" }],
    planEntries: null,
    scope: "p1",
    loadError: false,
    collectCandidates: null,
    collectLoading: false,
    loadPlans: vi.fn(),
    load: vi.fn(),
    createPlan: vi.fn(),
    renamePlan: vi.fn(),
    deletePlan: vi.fn(),
    collectEntry: vi.fn(),
    removePlanEntry: vi.fn(),
    loadCollectCandidates: vi.fn(),
  };
});

/** 真文案渲染基座:plan 命名空间经 NextIntlClientProvider 注入。 */
function renderPlanView(): void {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ plan: planMessages }}>
      <PlanView planId="p1" />
    </NextIntlClientProvider>,
  );
}

describe("PlanView:装载", () => {
  it("载荷未落 → 呈现加载态,不呈现成员", () => {
    renderPlanView();
    expect(screen.queryByText("章节习题第一轮")).toBeNull();
    expect(screen.getByText(/加载/)).toBeTruthy();
  });

  it("载荷落定 → 呈现计划名与派生区间头(AC-4 纵览)", () => {
    storeState.current = { ...storeState.current, planEntries: VIEW };
    renderPlanView();
    // 计划名同时呈现在切换器胶囊与载荷头,以 heading 角色定位载荷头;
    // 派生区间以完整 "起 ~ 止" 文案定位,与成员卡日期字面区分
    expect(screen.getByRole("heading", { name: "高数一轮" })).toBeTruthy();
    expect(screen.getByText(/2026-12-14 ~ 2026-12-20/)).toBeTruthy();
    expect(screen.getByText("章节习题第一轮")).toBeTruthy();
  });
});

describe("PlanView:空计划引导(AC-1)", () => {
  it("成员为空 → 呈现排日程引导(新建入口可见)", () => {
    storeState.current = {
      ...storeState.current,
      planEntries: { ...VIEW, entries: [] },
    };
    renderPlanView();
    expect(screen.getByRole("button", { name: "新建日程" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "收纳日程" })).toBeTruthy();
  });
});

describe("PlanView:动作接线", () => {
  it("成员条目移出 → removePlanEntry 收到计划与条目 id(S-08)", () => {
    storeState.current = { ...storeState.current, planEntries: VIEW };
    renderPlanView();
    fireEvent.click(screen.getByRole("button", { name: "移出计划" }));
    expect(storeState.current.removePlanEntry).toHaveBeenCalledWith("p1", "e1");
  });

  it("打开收纳弹层 → 弹层可开,S-06 收纳回调接到 collectEntry", () => {
    storeState.current = { ...storeState.current, planEntries: VIEW };
    renderPlanView();
    fireEvent.click(screen.getByRole("button", { name: "收纳日程" }));
    expect(screen.getByRole("dialog", { name: "收纳日程" })).toBeTruthy();
  });
});

describe("PlanView:计划管理接线(M-1)", () => {
  it("计划切换器呈现名下计划,重命名回调接到 renamePlan", () => {
    storeState.current = { ...storeState.current, planEntries: VIEW };
    renderPlanView();
    expect(screen.getByRole("tab", { name: "高数一轮" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "重命名高数一轮" }));
    const input = screen.getByLabelText("重命名计划");
    fireEvent.change(input, { target: { value: "新名" } });
    fireEvent.click(screen.getByRole("button", { name: "确认重命名" }));
    expect(storeState.current.renamePlan).toHaveBeenCalledWith("p1", {
      name: "新名",
    });
  });

  it("切换计划标签 → load 收到选中计划 id", () => {
    storeState.current = { ...storeState.current, planEntries: VIEW };
    renderPlanView();
    fireEvent.click(screen.getByRole("tab", { name: "高数一轮" }));
    expect(storeState.current.load).toHaveBeenCalledWith("p1");
  });

  it("删除计划确认 → deletePlan 收到计划 id", () => {
    storeState.current = { ...storeState.current, planEntries: VIEW };
    renderPlanView();
    fireEvent.click(screen.getByRole("button", { name: "删除高数一轮" }));
    fireEvent.click(screen.getByRole("button", { name: "确认删除" }));
    expect(storeState.current.deletePlan).toHaveBeenCalledWith("p1");
  });

  it("新建计划表单 → 填写确认调用 createPlan 并收起,取消收起", async () => {
    storeState.current = { ...storeState.current, planEntries: VIEW };
    renderPlanView();
    fireEvent.click(screen.getByRole("button", { name: "新建计划" }));
    const input = screen.getByLabelText("新建计划名称");
    fireEvent.change(input, { target: { value: "英语计划" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "确认创建" }));
    });
    expect(storeState.current.createPlan).toHaveBeenCalledWith({
      name: "英语计划",
    });
    expect(screen.queryByLabelText("新建计划名称")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "新建计划" }));
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.queryByLabelText("新建计划名称")).toBeNull();
  });
});

describe("PlanView:收纳弹层回调", () => {
  it("选中候选确认 → collectEntry 收到计划与条目 id;取消关闭弹层", () => {
    storeState.current = {
      ...storeState.current,
      planEntries: VIEW,
      collectCandidates: [
        {
          id: "c1",
          date: "2026-12-15",
          title: "待收纳日程",
          content: null,
          startTime: "2026-12-15T08:00",
          endTime: null,
        },
      ],
    };
    renderPlanView();
    fireEvent.click(screen.getByRole("button", { name: "收纳日程" }));
    fireEvent.click(screen.getByRole("option", { name: /待收纳日程/ }));
    fireEvent.click(screen.getByRole("button", { name: "收纳" }));
    expect(storeState.current.collectEntry).toHaveBeenCalledWith("p1", "c1");
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
