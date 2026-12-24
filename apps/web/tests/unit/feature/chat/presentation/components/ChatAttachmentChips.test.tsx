/**
 * 已选附件 chip 列表测试(纯 props 驱动):文件名呈现、逐 chip 移除回调
 * 携序号、空列表零渲染;校验与发送编排归 ChatThread 挂接层,不在此测。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import ChatAttachmentChips, {
  type PendingAttachment,
} from "@/feature/chat/presentation/components/ChatAttachmentChips";

afterEach(cleanup);

const ATTACHMENTS: PendingAttachment[] = [
  {
    filename: "讲义.md",
    size: 1024,
    mediaType: "text/markdown",
    dataUrl: "data:text/markdown;base64,YWJj",
  },
  {
    filename: "要点.txt",
    size: 3,
    mediaType: "text/plain",
    dataUrl: "data:text/plain;base64,YWJj",
  },
];

describe("ChatAttachmentChips 已选附件列表", () => {
  it("逐 chip 呈现文件名与移除按钮", () => {
    render(
      <ChatAttachmentChips
        attachments={ATTACHMENTS}
        onRemove={vi.fn()}
        removeLabel="移除"
      />,
    );
    expect(screen.getByText("讲义.md")).toBeDefined();
    expect(screen.getByText("要点.txt")).toBeDefined();
    expect(screen.getAllByRole("button", { name: "移除" })).toHaveLength(2);
  });

  it("移除回调携 chip 序号", () => {
    const onRemove = vi.fn();
    render(
      <ChatAttachmentChips
        attachments={ATTACHMENTS}
        onRemove={onRemove}
        removeLabel="移除"
      />,
    );
    fireEvent.click(screen.getAllByRole("button", { name: "移除" })[1]!);
    expect(onRemove).toHaveBeenCalledWith(1);
  });

  it("空列表零渲染", () => {
    const { container } = render(
      <ChatAttachmentChips
        attachments={[]}
        onRemove={vi.fn()}
        removeLabel="移除"
      />,
    );
    expect(container.children).toHaveLength(0);
  });
});
