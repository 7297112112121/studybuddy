/**
 * AI 功能全局侧栏测试(src/app/(app)/_shell/AiRail.tsx):侧栏区域
 * 在场(testid)与聊天轨组合层挂载;聊天轨内部归 features/chat 自测。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import AiRail from "@/app/(app)/_shell/AiRail";

vi.mock("@/features/chat", () => ({
  ChatRail: () => <div data-testid="chat-rail">CHAT_RAIL</div>,
}));

afterEach(cleanup);

describe("AiRail 全局侧栏", () => {
  it("侧栏区域在场并挂载聊天轨组合层", () => {
    render(<AiRail />);

    expect(screen.getByTestId("ai-rail")).toBeDefined();
    expect(screen.getByTestId("chat-rail")).toBeDefined();
  });
});
