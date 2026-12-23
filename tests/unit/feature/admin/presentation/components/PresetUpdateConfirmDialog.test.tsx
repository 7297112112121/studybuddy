/**
 * 系统预定义配置更新确认弹窗测试(纯 props 驱动):固定警示文案、确定/取消
 * 回调、在途禁点与失败条呈现;场景 S-01/S-05/S-07。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import PresetUpdateConfirmDialog from "@/feature/admin/presentation/components/PresetUpdateConfirmDialog";
import adminMessages from "@/share/locales/zh-CN/admin.json";

afterEach(cleanup);

function renderDialog(
  overrides: Partial<Parameters<typeof PresetUpdateConfirmDialog>[0]> = {},
) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <PresetUpdateConfirmDialog
        open
        updating={false}
        error={null}
        onConfirm={onConfirm}
        onCancel={onCancel}
        {...overrides}
      />
    </NextIntlClientProvider>,
  );
  return { onConfirm, onCancel };
}

describe("PresetUpdateConfirmDialog 更新确认弹窗", () => {
  it("关闭态不呈现警示文案与按钮(由打开态收起后)", () => {
    renderDialog();
    expect(
      screen.getByText(
        "更新为系统预定义配置将覆盖你的配置且无法恢复，确定吗？",
      ),
    ).toBeDefined();

    cleanup();
    renderDialog({ open: false });
    expect(
      screen.queryByText(
        "更新为系统预定义配置将覆盖你的配置且无法恢复，确定吗？",
      ),
    ).toBeNull();
  });

  it("打开态呈现固定警示文案与确定/取消按钮", () => {
    renderDialog();

    expect(
      screen.getByText(
        "更新为系统预定义配置将覆盖你的配置且无法恢复，确定吗？",
      ),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "确定" })).toBeDefined();
    expect(screen.getByRole("button", { name: "取消" })).toBeDefined();
  });

  it("点击确定与取消分别直转回调", () => {
    const { onConfirm, onCancel } = renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "确定" }));
    fireEvent.click(screen.getByRole("button", { name: "取消" }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("在途时确定钮禁用防双发", () => {
    renderDialog({ updating: true });

    expect(
      (screen.getByRole("button", { name: "确定" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("模型未绑定失败呈现绑定提示与失败条", () => {
    renderDialog({ error: "modelMissing" });

    expect(screen.getByText("请选择绑定模型")).toBeDefined();
  });

  it("其他失败呈现在弹窗内保留重试", () => {
    renderDialog({ error: "failed" });

    expect(screen.getByText("更新失败,请稍后重试")).toBeDefined();
    expect(screen.getByRole("button", { name: "确定" })).toBeDefined();
  });
});
