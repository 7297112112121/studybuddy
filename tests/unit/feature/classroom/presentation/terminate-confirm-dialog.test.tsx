/**
 * 终止处置确认弹窗组件测试:确认触发终止回调、取消停留回调、关闭态不呈
 * 现。文案走 classroom 命名空间 i18n。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import { TerminateConfirmDialog } from "@/feature/classroom/presentation/components/terminate-confirm-dialog";
import classroomMessages from "@/share/locales/zh-CN/classroom.json";

afterEach(cleanup);

function renderDialog(overrides?: {
  open?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
}) {
  const props = {
    open: true,
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
  render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ classroom: classroomMessages }}
    >
      <TerminateConfirmDialog {...props} />
    </NextIntlClientProvider>,
  );
  return props;
}

describe("TerminateConfirmDialog 终止处置弹窗", () => {
  it("确认:点击终止并离开触发 onConfirm 回调", () => {
    const { onConfirm } = renderDialog();

    fireEvent.click(screen.getByTestId("terminate-confirm"));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("取消:点击留在此页触发 onCancel 回调且不触发 onConfirm", () => {
    const { onConfirm, onCancel } = renderDialog();

    fireEvent.click(screen.getByTestId("terminate-cancel"));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("关闭态:不呈现弹窗内容", () => {
    renderDialog({ open: false });

    expect(screen.queryByTestId("terminate-confirm")).toBeNull();
  });
});
