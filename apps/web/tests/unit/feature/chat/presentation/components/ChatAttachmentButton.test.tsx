/**
 * 附件按钮测试(纯 props 驱动):label 与 accept 落地、选择回调上抛;
 * 发送编排归 ChatThread 挂接层,不在此测。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import ChatAttachmentButton from "@/feature/chat/presentation/components/ChatAttachmentButton";

afterEach(cleanup);

const ACCEPT = ".doc,.docx,.md,.txt";

function renderButton(
  onFilesSelected: (files: FileList) => void = vi.fn(),
  disabled = false,
) {
  return render(
    <ChatAttachmentButton
      label="添加文件"
      accept={ACCEPT}
      disabled={disabled}
      onFilesSelected={onFilesSelected}
    />,
  );
}

describe("ChatAttachmentButton 附件按钮", () => {
  it("渲染:label 与隐藏文件输入 accept 同源", () => {
    renderButton();
    expect(screen.getByRole("button", { name: "添加文件" })).toBeDefined();
    const input = screen.getByLabelText("添加文件", {
      selector: "input[type=file]",
    }) as HTMLInputElement;
    expect(input.accept).toBe(ACCEPT);
  });

  it("选择文件后回调上抛 FileList", () => {
    const onFilesSelected = vi.fn();
    renderButton(onFilesSelected);
    const input = screen.getByLabelText("添加文件", {
      selector: "input[type=file]",
    }) as HTMLInputElement;
    const file = new File(["# 第一章"], "讲义.md", { type: "text/markdown" });
    Object.defineProperty(input, "files", { value: [file] });
    fireEvent.change(input);
    expect(onFilesSelected).toHaveBeenCalledTimes(1);
  });
});
