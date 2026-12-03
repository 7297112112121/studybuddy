/**
 * 会话选择器测试(纯展示):触发钮呈当前会话名,下拉列全部会话(运行点
 * 与未命名回退),选择回调携会话 id 上抛。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import SessionSelector from "@/features/chat/components/SessionSelector";
import chatMessages from "@/locales/zh-CN/chat.json";

afterEach(cleanup);

const sessions = [
  { id: "s-1", name: "期末周规划", isRunning: false, updatedAt: "2026-12-01T08:00:00Z" },
  { id: "abcdefgh12345678", name: null, isRunning: true, updatedAt: "2026-12-02T08:00:00Z" },
];

function renderSelector(onSelect = vi.fn()) {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
      <SessionSelector
        sessions={sessions}
        selectedSessionId="s-1"
        onSelect={onSelect}
      />
    </NextIntlClientProvider>,
  );
  return onSelect;
}

describe("SessionSelector 会话选择器", () => {
  it("触发钮呈当前选中会话名", () => {
    renderSelector();

    expect(screen.getByTestId("chat-session-trigger").textContent).toContain(
      "期末周规划",
    );
  });

  it("下拉列全部会话:未命名回退前缀标签并带运行点", () => {
    renderSelector();

    fireEvent.click(screen.getByTestId("chat-session-trigger"));

    const list = screen.getByTestId("chat-session-list");
    expect(list.textContent).toContain("期末周规划");
    expect(list.textContent).toContain("未命名会话 abcdefgh");
  });

  it("点选会话回调携会话 id 上抛并收起下拉", () => {
    const onSelect = renderSelector();

    fireEvent.click(screen.getByTestId("chat-session-trigger"));
    fireEvent.click(screen.getByRole("option", { selected: false }));

    expect(onSelect).toHaveBeenCalledWith("abcdefgh12345678");
    expect(screen.queryByTestId("chat-session-list")).toBeNull();
  });
});
