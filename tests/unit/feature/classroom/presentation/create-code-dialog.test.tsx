/**
 * 新建代码对话框组件测试:开关呈现、命名提交门(trim/长度 inline 错误)、
 * 提交 pending 禁用、成功关闭、重名字段错误与可重试错误分流、取消。文案
 * 走 classroom 命名空间 i18n。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import type { CreateCodeOutcome } from "@/feature/classroom/presentation/store";
import { CreateCodeDialog } from "@/feature/classroom/presentation/components/create-code-dialog";
import classroomMessages from "@/share/locales/zh-CN/classroom.json";

afterEach(cleanup);

/** 手工控阀提交:测试按序放行构造 pending 窗口。 */
function deferredOutcome() {
  let resolve!: (outcome: CreateCodeOutcome) => void;
  const settled = new Promise<CreateCodeOutcome>((res) => {
    resolve = res;
  });
  return { settled, resolve };
}

function renderDialog(overrides?: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onSubmit?: (name: string) => Promise<CreateCodeOutcome>;
}) {
  const props = {
    open: true,
    onOpenChange: vi.fn(),
    onSubmit: vi.fn(async () => ({ ok: true }) as CreateCodeOutcome),
    ...overrides,
  };
  render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ classroom: classroomMessages }}
    >
      <CreateCodeDialog {...props} />
    </NextIntlClientProvider>,
  );
  return props;
}

function typeName(name: string): void {
  const input = screen.getByTestId("create-code-name-input");
  input.setAttribute("value", "");
  (input as HTMLInputElement).value = name;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("CreateCodeDialog 新建代码对话框", () => {
  it("open=false 不呈现对话框", () => {
    renderDialog({ open: false });

    expect(screen.queryByTestId("create-code-dialog")).toBeNull();
  });

  it("open=true 呈现标题、名称输入与确认/取消(默认态文案逐字)", () => {
    renderDialog();

    expect(screen.getByTestId("create-code-dialog")).toBeDefined();
    expect(screen.getByTestId("create-code-title").textContent).toBe(
      "新建代码",
    );
    expect(screen.getByTestId("create-code-name-label").textContent).toBe(
      "名称",
    );
    expect(screen.getByTestId("create-code-confirm").textContent).toBe("创建");
    expect(screen.getByTestId("create-code-cancel").textContent).toBe("取消");
  });

  it("名称 trim 后为空:不提交且 inline 呈现必填错误(SC-03)", () => {
    const props = renderDialog();

    typeName("   ");
    screen
      .getByTestId("create-code-confirm")
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(props.onSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId("create-code-name-error").textContent).toBe(
      "名称不能为空",
    );
  });

  it("名称超 50 字符:不提交且 inline 呈现超长错误(SC-03)", () => {
    const props = renderDialog();

    typeName("a".repeat(51));
    screen
      .getByTestId("create-code-confirm")
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(props.onSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId("create-code-name-error").textContent).toBe(
      "名称不能超过 50 个字符",
    );
  });

  it("合法名称提交携带去首尾空白后的名称(SC-02)", () => {
    const props = renderDialog();

    typeName("  排序练习  ");
    screen
      .getByTestId("create-code-confirm")
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(props.onSubmit).toHaveBeenCalledWith("排序练习");
  });

  it("提交 pending 中确认按钮禁用且文案为创建中(Disabled 状态陈列)", async () => {
    const gate = deferredOutcome();
    renderDialog({ onSubmit: vi.fn(() => gate.settled) });

    typeName("某份");
    screen
      .getByTestId("create-code-confirm")
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));

    const confirm = screen.getByTestId(
      "create-code-confirm",
    ) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(confirm.textContent).toBe("创建中");

    gate.resolve({ ok: true });
    await waitFor(() => expect(confirm.disabled).toBe(false));
  });

  it("提交成功:回调关闭对话框(SC-02)", async () => {
    const props = renderDialog();

    typeName("某份");
    screen
      .getByTestId("create-code-confirm")
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));

    await waitFor(() => expect(props.onOpenChange).toHaveBeenCalledWith(false));
  });

  it("重名域码字段错误:inline 呈现已存在同名,对话框保留(SC-04)", async () => {
    const props = renderDialog({
      onSubmit: vi.fn(async () => ({
        ok: false,
        fieldErrors: { name: "classroom.error.nameDuplicate" },
      })),
    });

    typeName("重名份");
    screen
      .getByTestId("create-code-confirm")
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));

    await waitFor(() =>
      expect(screen.getByTestId("create-code-name-error").textContent).toBe(
        "已存在同名代码",
      ),
    );
    expect(props.onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByTestId("create-code-dialog")).toBeDefined();
  });

  it("技术失败:呈现可重试错误,对话框保留(SC-13)", async () => {
    const props = renderDialog({
      onSubmit: vi.fn(async () => ({ ok: false, retryable: true })),
    });

    typeName("某份");
    screen
      .getByTestId("create-code-confirm")
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));

    await waitFor(() =>
      expect(screen.getByTestId("create-code-retry-error").textContent).toBe(
        "创建失败,请重试",
      ),
    );
    expect(props.onOpenChange).not.toHaveBeenCalled();
  });

  it("取消:回调关闭对话框(SC-05)", () => {
    const props = renderDialog();

    screen
      .getByTestId("create-code-cancel")
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });
});
