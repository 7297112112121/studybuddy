/**
 * 附件读取失败提示块测试(纯 props 驱动):alert 语义呈现、文件名与文案
 * 落地、移除重试回调上抛;失败态编排归 ChatThread 挂接层,不在此测。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import ChatAttachmentFailed from "@/feature/chat/presentation/components/ChatAttachmentFailed";

afterEach(cleanup);

describe("ChatAttachmentFailed 附件失败提示块", () => {
  it("alert 语义呈现文件名与文案,移除重试回调上抛", () => {
    const onRemoveRetry = vi.fn();
    render(
      <ChatAttachmentFailed
        filename="讲义.docx"
        message="这个文件无法读取,移除后重新附上再发送"
        retryLabel="移除重试"
        onRemoveRetry={onRemoveRetry}
      />,
    );
    expect(screen.getByRole("alert")).toBeDefined();
    expect(screen.getByText(/讲义\.docx/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "移除重试" }));
    expect(onRemoveRetry).toHaveBeenCalledTimes(1);
  });
});
