/**
 * CollectEntryModal 组件交互测试(组件轨):真 zh-CN 文案渲染,证候选呈现、
 * 单选与收纳回调、空候选提示(S-07)与关闭回调。模块未落地,预期全红。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import { CollectEntryModal } from "@/feature/plan/presentation/components/CollectEntryModal";
import planMessages from "@/share/locales/zh-CN/plan.json";

afterEach(cleanup);

const CANDIDATES = [
  {
    id: "e1",
    date: "2026-12-14",
    title: "章节习题第一轮",
    content: null,
    startTime: "2026-12-14T09:30",
    endTime: "2026-12-14T10:30",
  },
  {
    id: "e2",
    date: "2026-12-15",
    title: "未定时间条目演示",
    content: null,
    startTime: null,
    endTime: null,
  },
];

/** 真文案渲染基座:plan 命名空间经 NextIntlClientProvider 注入。 */
function renderModal(props: {
  open?: boolean;
  candidates?: typeof CANDIDATES;
  candidatesLoading?: boolean;
  onCollect?: (entryId: string) => void;
  onClose?: () => void;
}): void {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ plan: planMessages }}>
      <CollectEntryModal
        open={props.open ?? true}
        candidates={props.candidates ?? CANDIDATES}
        candidatesLoading={props.candidatesLoading ?? false}
        onCollect={props.onCollect ?? vi.fn()}
        onClose={props.onClose ?? vi.fn()}
      />
    </NextIntlClientProvider>,
  );
}

describe("CollectEntryModal:开合", () => {
  it("open=false → 不渲染对话", () => {
    renderModal({ open: false });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("open=true → 渲染候选列表(按候选序,日期排序由取数侧保证)", () => {
    renderModal({});
    expect(screen.getByRole("dialog", { name: "收纳日程" })).toBeTruthy();
    expect(screen.getByText("章节习题第一轮")).toBeTruthy();
    expect(screen.getByText("未定时间条目演示")).toBeTruthy();
  });

  it("点击关闭钮或取消 → onClose 被调", () => {
    const onClose = vi.fn();
    renderModal({ onClose });
    fireEvent.click(screen.getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe("CollectEntryModal:单选与收纳(S-06)", () => {
  it("未选中候选 → 收纳钮禁用(BR-2 单选语义)", () => {
    renderModal({});
    expect(
      (screen.getByRole("button", { name: "收纳" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("选中候选后确认 → onCollect 收到条目 id,一次一条", () => {
    const onCollect = vi.fn();
    renderModal({ onCollect });
    fireEvent.click(screen.getByRole("option", { name: /章节习题第一轮/ }));
    fireEvent.click(screen.getByRole("button", { name: "收纳" }));
    expect(onCollect).toHaveBeenCalledTimes(1);
    expect(onCollect).toHaveBeenCalledWith("e1");
  });
});

describe("CollectEntryModal:扩展态", () => {
  it("候选加载中 → 呈现加载提示,收纳钮禁用", () => {
    renderModal({ candidates: [], candidatesLoading: true });
    expect(screen.getByText(/正在加载/)).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "收纳" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("空候选 → 呈现无可收纳日程提示(S-07)", () => {
    renderModal({ candidates: [] });
    expect(screen.getByText(/没有可收纳的日程/)).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "收纳" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });
});
