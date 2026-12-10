/**
 * 角色确认交互卡测试(纯 props 驱动,锁定样式落地蓝本):字段与按钮渲染、
 * 校验错误文案位(BR-01/BR-02 形态)、操作失败文案位(BR-07 形态)、
 * 提交中禁点、只读与危险变体、回调上抛与字数计数;执行编排归 ChatThread
 * 挂接层(数据源待对齐项牵连),不在此测。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import RoleConfirmCard from "@/feature/chat/presentation/components/RoleConfirmCard";

afterEach(cleanup);

type CardProps = Parameters<typeof RoleConfirmCard>[0];

function renderCard(overrides: Partial<CardProps> = {}) {
  return render(
    <RoleConfirmCard
      title="确认条目"
      nameLabel="名称"
      nameValue="示例名称"
      nameMaxLength={50}
      contentLabel="说明"
      contentValue="这是一段示例说明文本。"
      contentMaxLength={2000}
      confirmText="确认创建"
      cancelText="取消"
      {...overrides}
    />,
  );
}

describe("RoleConfirmCard 角色确认交互卡", () => {
  it("默认渲染:标题、字段标签、值、动作按钮与字数计数", () => {
    renderCard();

    expect(screen.getByText("确认条目")).toBeDefined();
    expect(screen.getByLabelText("名称")).toBeDefined();
    expect(screen.getByLabelText("说明")).toBeDefined();
    expect(screen.getByDisplayValue("示例名称")).toBeDefined();
    expect(screen.getByDisplayValue("这是一段示例说明文本。")).toBeDefined();
    expect(screen.getByRole("button", { name: "确认创建" })).toBeDefined();
    expect(screen.getByRole("button", { name: "取消" })).toBeDefined();
    expect(
      screen.getByText((_, element) => element?.textContent === "11 / 2000"),
    ).toBeDefined();
  });

  it("名称校验错误:错误文案呈现且输入框 aria-invalid 置真", () => {
    renderCard({ nameError: "名称需为 1–50 个字,换一个试试" });

    expect(screen.getByText("名称需为 1–50 个字,换一个试试")).toBeDefined();
    expect(
      (screen.getByLabelText("名称") as HTMLInputElement).getAttribute(
        "aria-invalid",
      ),
    ).toBe("true");
  });

  it("内容校验错误:错误文案呈现", () => {
    renderCard({ contentError: "提示词需为 1–2000 个字,精简一点" });

    expect(screen.getByText("提示词需为 1–2000 个字,精简一点")).toBeDefined();
  });

  it("操作失败文案位:失败行呈现于动作行上方", () => {
    renderCard({ actionError: "操作没有成功,请重试" });

    expect(screen.getByText("操作没有成功,请重试")).toBeDefined();
  });

  it("提交中:确认与取消按钮禁点且确认按钮呈旋转图标", () => {
    renderCard({ submitting: true });

    const confirm = screen.getByRole("button", { name: "确认创建" });
    const cancel = screen.getByRole("button", { name: "取消" });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    expect((cancel as HTMLButtonElement).disabled).toBe(true);
    expect(confirm.querySelector(".animate-spin")).not.toBeNull();
  });

  it("只读变体:字段禁编辑,确认按钮同步禁点", () => {
    renderCard({ readOnly: true });

    expect((screen.getByLabelText("名称") as HTMLInputElement).disabled).toBe(
      true,
    );
    expect(
      (screen.getByLabelText("说明") as HTMLTextAreaElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole("button", { name: "确认创建" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("危险变体:标题与确认按钮转功能红", () => {
    renderCard({
      variant: "destructive",
      title: "确认删除",
      confirmText: "确认删除",
    });

    expect(
      screen.getByRole("heading", { name: "确认删除" }).className,
    ).toContain("text-destructive");
    expect(
      screen.getByRole("button", { name: "确认删除" }).className,
    ).toContain("bg-destructive");
  });

  it("输入回调:名称与内容变更携新值上抛", () => {
    const onNameChange = vi.fn();
    const onContentChange = vi.fn();
    renderCard({ onNameChange, onContentChange });

    fireEvent.change(screen.getByLabelText("名称"), {
      target: { value: "新名称" },
    });
    fireEvent.change(screen.getByLabelText("说明"), {
      target: { value: "新说明" },
    });

    expect(onNameChange).toHaveBeenCalledWith("新名称");
    expect(onContentChange).toHaveBeenCalledWith("新说明");
  });

  it("确认与取消回调上抛", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    renderCard({ onConfirm, onCancel });

    fireEvent.click(screen.getByRole("button", { name: "确认创建" }));
    fireEvent.click(screen.getByRole("button", { name: "取消" }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("字段 maxLength 与上限一致(50 / 2000)", () => {
    renderCard();

    expect((screen.getByLabelText("名称") as HTMLInputElement).maxLength).toBe(
      50,
    );
    expect(
      (screen.getByLabelText("说明") as HTMLTextAreaElement).maxLength,
    ).toBe(2000);
  });

  it("未传内容上限时不呈现字数计数", () => {
    renderCard({ contentMaxLength: undefined });

    expect(screen.queryByText("/")).toBeNull();
  });
});
