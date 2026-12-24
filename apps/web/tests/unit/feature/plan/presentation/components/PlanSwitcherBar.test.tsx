/**
 * PlanSwitcherBar 组件交互测试(组件轨):真 zh-CN 文案渲染,组件为纯展示+
 * 回调上抛(订阅由 PlanView 承担),证切换回调、新建回调、行内重命名上抛
 * 与删除确认链路。模块未落地,预期全红(导入缺失型)。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import { PlanSwitcherBar } from "@/feature/plan/presentation/components/PlanSwitcherBar";
import planMessages from "@/share/locales/zh-CN/plan.json";

afterEach(cleanup);

const PLANS = [
  { id: "p1", name: "计划一" },
  { id: "p2", name: "计划二" },
];

/** 真文案渲染基座:plan 命名空间经 NextIntlClientProvider 注入。 */
function renderBar(props: {
  plans?: typeof PLANS;
  currentPlanId?: string | null;
  onSelect?: (planId: string) => void;
  onCreate?: () => void;
  onRename?: (planId: string, name: string) => void;
  onDelete?: (planId: string) => void;
}): void {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ plan: planMessages }}>
      <PlanSwitcherBar
        plans={props.plans ?? PLANS}
        currentPlanId={
          props.currentPlanId === undefined ? "p1" : props.currentPlanId
        }
        onSelect={props.onSelect ?? vi.fn()}
        onCreate={props.onCreate ?? vi.fn()}
        onRename={props.onRename ?? vi.fn()}
        onDelete={props.onDelete ?? vi.fn()}
      />
    </NextIntlClientProvider>,
  );
}

describe("PlanSwitcherBar:切换", () => {
  it("渲染名下计划胶囊,当前计划带 aria-selected", () => {
    renderBar({});
    expect(
      screen.getByRole("tab", { name: "计划一" }).getAttribute("aria-selected"),
    ).toBe("true");
    expect(
      screen.getByRole("tab", { name: "计划二" }).getAttribute("aria-selected"),
    ).toBe("false");
  });

  it("点击他项 → onSelect 收到目标计划 id", () => {
    const onSelect = vi.fn();
    renderBar({ onSelect });
    fireEvent.click(screen.getByRole("tab", { name: "计划二" }));
    expect(onSelect).toHaveBeenCalledWith("p2");
  });
});

describe("PlanSwitcherBar:新建", () => {
  it("点击新建钮 → onCreate 被调", () => {
    const onCreate = vi.fn();
    renderBar({ onCreate });
    fireEvent.click(screen.getByRole("button", { name: "新建计划" }));
    expect(onCreate).toHaveBeenCalledTimes(1);
  });
});

describe("PlanSwitcherBar:重命名(D-05)", () => {
  it("重命名确认 → onRename 收到计划 id 与新名称", () => {
    const onRename = vi.fn();
    renderBar({ onRename });
    fireEvent.click(screen.getByRole("button", { name: "重命名计划一" }));
    const input = screen.getByLabelText("重命名计划");
    fireEvent.change(input, { target: { value: "新名" } });
    fireEvent.click(screen.getByRole("button", { name: "确认重命名" }));
    expect(onRename).toHaveBeenCalledWith("p1", "新名");
  });
});

describe("PlanSwitcherBar:删除确认链路(BR-10)", () => {
  it("删除钮先出确认对话,确认后 onDelete 收到计划 id;未确认不调", () => {
    const onDelete = vi.fn();
    renderBar({ onDelete });
    fireEvent.click(screen.getByRole("button", { name: "删除计划一" }));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "确认删除" }));
    expect(onDelete).toHaveBeenCalledWith("p1");
  });

  it("确认对话警示日程不删(AC-5 文案语义)", () => {
    renderBar({});
    fireEvent.click(screen.getByRole("button", { name: "删除计划一" }));
    expect(screen.getByRole("alertdialog").textContent).toMatch(
      /日程不会被删除/,
    );
  });
});

describe("PlanSwitcherBar:无计划空态(M-6/AC-6)", () => {
  it("空计划列表 → 呈现创建引导,点击 onCreate", () => {
    const onCreate = vi.fn();
    renderBar({ plans: [], currentPlanId: null, onCreate });
    fireEvent.click(screen.getByRole("button", { name: "创建第一个计划" }));
    expect(onCreate).toHaveBeenCalledTimes(1);
  });
});
