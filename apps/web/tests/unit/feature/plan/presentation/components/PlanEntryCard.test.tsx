/**
 * PlanEntryCard 组件交互测试(组件轨):真 zh-CN 文案渲染,证条目信息呈现
 * (日期/标题/时间徽标含未定时间形态)与移出回调(BR-4 自身信息不变由
 * 接口轨承接,本轨只证呈现与回调)。模块未落地,预期全红。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import { PlanEntryCard } from "@/feature/plan/presentation/components/PlanEntryCard";
import planMessages from "@/share/locales/zh-CN/plan.json";
import type { PlanEntryView } from "@/feature/plan/validation";

afterEach(cleanup);

const ENTRY: PlanEntryView = {
  id: "e1",
  date: "2026-12-14",
  title: "章节习题第一轮",
  content: null,
  startTime: "2026-12-14T09:30",
  endTime: "2026-12-14T10:30",
  orderValue: null,
};

/** 真文案渲染基座:plan 命名空间经 NextIntlClientProvider 注入。 */
function renderCard(props: {
  entry?: typeof ENTRY;
  onRemove?: (entryId: string) => void;
  removing?: boolean;
}): void {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ plan: planMessages }}>
      <PlanEntryCard
        entry={props.entry ?? ENTRY}
        onRemove={props.onRemove ?? vi.fn()}
        removing={props.removing}
      />
    </NextIntlClientProvider>,
  );
}

describe("PlanEntryCard:信息呈现", () => {
  it("呈现日期、标题与时间段", () => {
    renderCard({});
    expect(screen.getByText("2026-12-14")).toBeTruthy();
    expect(screen.getByText("章节习题第一轮")).toBeTruthy();
    expect(screen.getByText(/09:30/)).toBeTruthy();
  });

  it("无时间日程呈现未定时间徽标文字(BR-8 形态,不只靠颜色)", () => {
    renderCard({
      entry: { ...ENTRY, startTime: null, endTime: null, orderValue: 3 },
    });
    expect(screen.getByText(/未定时间/)).toBeTruthy();
  });
});

describe("PlanEntryCard:移出(S-08)", () => {
  it("点击移出 → onRemove 收到条目 id", () => {
    const onRemove = vi.fn();
    renderCard({ onRemove });
    fireEvent.click(screen.getByRole("button", { name: "移出计划" }));
    expect(onRemove).toHaveBeenCalledWith("e1");
  });

  it("移出进行中 → 按钮禁用不重复触发(S-13)", () => {
    const onRemove = vi.fn();
    renderCard({ onRemove, removing: true });
    const button = screen.getByRole("button", { name: /移出/ });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button);
    expect(onRemove).not.toHaveBeenCalled();
  });
});
