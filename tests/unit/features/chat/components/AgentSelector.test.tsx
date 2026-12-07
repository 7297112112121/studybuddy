/**
 * agent 选择器测试(纯展示):触发钮呈当前 agent 名,下拉列全部 agent,
 * 选择回调携 agent id 上抛并收合下拉;真实链路归 e2e 轨。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AgentSelector from "@/features/chat/components/AgentSelector";
import chatMessages from "@/locales/zh-CN/chat.json";

afterEach(cleanup);

const agents = [
  { id: "agt-1", name: "学习规划师", createdAt: "2026-12-01T08:00:00Z" },
  { id: "agt-2", name: "答疑伙伴", createdAt: "2026-12-02T08:00:00Z" },
];

function renderSelector(onSelect = vi.fn()) {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
      <AgentSelector
        agents={agents}
        selectedAgentId="agt-1"
        onSelect={onSelect}
      />
    </NextIntlClientProvider>,
  );
  return onSelect;
}

describe("AgentSelector agent 选择器", () => {
  it("触发钮呈当前选中 agent 名", () => {
    renderSelector();

    expect(screen.getByTestId("chat-agent-trigger").textContent).toBe(
      "学习规划师",
    );
  });

  it("无选中 agent 时触发钮呈「学习伙伴」标签", () => {
    render(
      <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
        <AgentSelector
          agents={agents}
          selectedAgentId={null}
          onSelect={vi.fn()}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByTestId("chat-agent-trigger").textContent).toBe(
      "学习伙伴",
    );
  });

  it("展开下拉列全部 agent,选中项 aria-selected 标记", () => {
    renderSelector();

    fireEvent.click(screen.getByTestId("chat-agent-trigger"));

    const list = screen.getByTestId("chat-agent-list");
    expect(list).toBeDefined();
    expect(screen.getByRole("option", { name: "答疑伙伴" })).toBeDefined();
    expect(
      screen
        .getByRole("option", { name: "学习规划师" })
        .getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("点击选项回调携 agent id 上抛并收合下拉", () => {
    const onSelect = renderSelector();

    fireEvent.click(screen.getByTestId("chat-agent-trigger"));
    fireEvent.click(screen.getByRole("option", { name: "答疑伙伴" }));

    expect(onSelect).toHaveBeenCalledWith("agt-2");
    expect(screen.queryByTestId("chat-agent-list")).toBeNull();
  });
});
