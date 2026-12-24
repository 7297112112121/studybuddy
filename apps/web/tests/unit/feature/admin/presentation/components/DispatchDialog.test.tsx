/**
 * 投送新建弹窗交互测试(AXY-32):闹钟式形态切换的条件字段呈现、规格
 * 完整性门控、动作与内容载荷直转、取消与失败条呈现;纯 props 驱动,
 * store 编排归持有层测试。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import DispatchDialog from "@/feature/admin/presentation/components/DispatchDialog";
import adminMessages from "@/share/locales/zh-CN/admin.json";

afterEach(cleanup);

type DialogProps = Parameters<typeof DispatchDialog>[0];

function renderDialog(overrides: Partial<DialogProps> = {}): DialogProps {
  const props: DialogProps = {
    open: true,
    creating: false,
    createError: false,
    onSubmit: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <DispatchDialog {...props} />
    </NextIntlClientProvider>,
  );
  return props;
}

function dialog(): HTMLElement {
  return screen.getByRole("alertdialog");
}

describe("DispatchDialog 新建投送弹窗", () => {
  it("弹窗关:不呈现任何内容", () => {
    renderDialog({ open: false });

    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("缺省形态每天 08:00:提交载荷携 daily 规格(内容 trim)", () => {
    const { onSubmit } = renderDialog();

    fireEvent.change(within(dialog()).getByLabelText("内容"), {
      target: { value: "  到点提醒复习  " },
    });
    fireEvent.click(
      within(dialog()).getByRole("button", { name: "创建并启用" }),
    );

    expect(onSubmit).toHaveBeenCalledWith({
      scheduleSpec: { mode: "daily", time: "08:00" },
      actionType: "greet",
      contentText: "到点提醒复习",
      enabled: true,
    });
  });

  it("once 形态:具体时间字段在场、时刻字段退场,onceAt 入载荷", () => {
    const { onSubmit } = renderDialog();

    const modeSelect = within(dialog()).getByLabelText("重复方式");
    fireEvent.change(modeSelect, { target: { value: "once" } });
    expect(within(dialog()).queryByLabelText("时刻")).toBeNull();
    fireEvent.change(within(dialog()).getByLabelText("具体时间"), {
      target: { value: "2026-12-15T08:30" },
    });
    fireEvent.change(within(dialog()).getByLabelText("内容"), {
      target: { value: "内容" },
    });
    fireEvent.click(
      within(dialog()).getByRole("button", { name: "创建并启用" }),
    );

    expect(onSubmit).toHaveBeenCalledWith({
      scheduleSpec: { mode: "once", onceAt: "2026-12-15T08:30" },
      actionType: "greet",
      contentText: "内容",
      enabled: true,
    });
  });

  it("once 未填具体时间:提交钮禁用(specComplete 门控)", () => {
    renderDialog();

    fireEvent.change(within(dialog()).getByLabelText("重复方式"), {
      target: { value: "once" },
    });
    fireEvent.change(within(dialog()).getByLabelText("内容"), {
      target: { value: "内容" },
    });

    expect(
      within(dialog()).getByRole("button", { name: "创建并启用" }),
    ).toHaveProperty("disabled", true);
  });

  it("weekly 形态:星期选择在场并入载荷(周日 0)", () => {
    const { onSubmit } = renderDialog();

    fireEvent.change(within(dialog()).getByLabelText("重复方式"), {
      target: { value: "weekly" },
    });
    expect(within(dialog()).getByLabelText("星期")).toBeDefined();
    fireEvent.change(within(dialog()).getByLabelText("星期"), {
      target: { value: "0" },
    });
    fireEvent.change(within(dialog()).getByLabelText("内容"), {
      target: { value: "内容" },
    });
    fireEvent.click(
      within(dialog()).getByRole("button", { name: "创建并启用" }),
    );

    expect(onSubmit).toHaveBeenCalledWith({
      scheduleSpec: { mode: "weekly", time: "08:00", weekday: 0 },
      actionType: "greet",
      contentText: "内容",
      enabled: true,
    });
  });

  it("monthly 形态:日期输入在场并入载荷,星期字段退场", () => {
    const { onSubmit } = renderDialog();

    fireEvent.change(within(dialog()).getByLabelText("重复方式"), {
      target: { value: "monthly" },
    });
    expect(within(dialog()).queryByLabelText("星期")).toBeNull();
    fireEvent.change(within(dialog()).getByLabelText("日期"), {
      target: { value: "15" },
    });
    fireEvent.change(within(dialog()).getByLabelText("内容"), {
      target: { value: "内容" },
    });
    fireEvent.click(
      within(dialog()).getByRole("button", { name: "创建并启用" }),
    );

    expect(onSubmit).toHaveBeenCalledWith({
      scheduleSpec: { mode: "monthly", time: "08:00", dayOfMonth: 15 },
      actionType: "greet",
      contentText: "内容",
      enabled: true,
    });
  });

  it("daily 形态:星期字段退场(形态字段互斥呈现)", () => {
    renderDialog();

    expect(within(dialog()).getByLabelText("时刻")).toBeDefined();
    expect(within(dialog()).queryByLabelText("星期")).toBeNull();
    expect(within(dialog()).queryByLabelText("日期")).toBeNull();
  });

  it("内容空白:提交禁用(纯空白不视作有效内容)", () => {
    renderDialog();

    fireEvent.change(within(dialog()).getByLabelText("内容"), {
      target: { value: "   " },
    });

    expect(
      within(dialog()).getByRole("button", { name: "创建并启用" }),
    ).toHaveProperty("disabled", true);
  });

  it("内容为空:提交禁用(BR-5 内容必填)", () => {
    renderDialog();

    expect(
      within(dialog()).getByRole("button", { name: "创建并启用" }),
    ).toHaveProperty("disabled", true);
  });

  it("动作二选:report 入载荷", () => {
    const { onSubmit } = renderDialog();

    fireEvent.change(within(dialog()).getByLabelText("动作"), {
      target: { value: "report" },
    });
    fireEvent.change(within(dialog()).getByLabelText("内容"), {
      target: { value: "内容" },
    });
    fireEvent.click(
      within(dialog()).getByRole("button", { name: "创建并启用" }),
    );

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ actionType: "report" }),
    );
  });

  it("createError 失败条在场;creating 在途提交禁用", () => {
    renderDialog({ createError: true, creating: true });
    fireEvent.change(within(dialog()).getByLabelText("内容"), {
      target: { value: "内容" },
    });

    expect(within(dialog()).getByText("操作没有成功,请重试")).toBeDefined();
    expect(
      within(dialog()).getByRole("button", { name: "创建并启用" }),
    ).toHaveProperty("disabled", true);
  });

  it("取消钮上抛 onCancel,不触发提交", () => {
    const { onSubmit, onCancel } = renderDialog();

    fireEvent.click(within(dialog()).getByRole("button", { name: "取消" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
