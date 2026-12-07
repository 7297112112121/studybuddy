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

  it("触发钮初始收合,展开后 aria-expanded 翻转", () => {
    renderSelector();

    const trigger = screen.getByTestId("chat-agent-trigger");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.getAttribute("aria-haspopup")).toBe("listbox");
    expect(trigger.getAttribute("type")).toBe("button");
    expect(trigger.className).toContain("justify-between");

    fireEvent.click(trigger);

    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(trigger.querySelector("svg")?.getAttribute("class")).toContain(
      "size-4 shrink-0 text-muted-foreground",
    );
  });

  it("点击遮罩层收合下拉", () => {
    renderSelector();

    fireEvent.click(screen.getByTestId("chat-agent-trigger"));
    const overlay = screen.getByRole("button", { name: "学习伙伴" });
    expect(overlay.className).toContain("fixed inset-0");
    fireEvent.click(overlay);

    expect(screen.queryByTestId("chat-agent-list")).toBeNull();
  });

  it("未选中项 aria-selected 为 false,下拉与选项样式类挂载", () => {
    renderSelector();

    fireEvent.click(screen.getByTestId("chat-agent-trigger"));

    expect(
      screen
        .getByRole("option", { name: "答疑伙伴" })
        .getAttribute("aria-selected"),
    ).toBe("false");
    expect(screen.getByTestId("chat-agent-list").className).toBe(
      "absolute z-20 mt-1 flex max-h-64 w-full flex-col overflow-y-auto rounded-lg border border-border bg-background p-1 shadow-lg",
    );
    expect(
      screen.getByRole("option", { name: "答疑伙伴" }).getAttribute("type"),
    ).toBe("button");
  });
});
