/**
 * agent 聊天列表测试(纯 props 驱动):单列表呈现与空态文案、首字头像、
 * 选中态与点选上抛、超长截断与方向键焦点;数据链路归 chat store 编排
 * 测试与 e2e 轨,不在此测。
 * (AXY-31:平台/用户分组与未读标记随域退役移除。)
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AgentChatList from "@/feature/chat/presentation/components/AgentChatList";
import chatMessages from "@/share/locales/zh-CN/chat.json";

afterEach(cleanup);

const AGENTS = [
  { id: "agt-1", name: "学习规划师", createdAt: "2026-12-01T08:00:00Z" },
  { id: "agt-2", name: "答疑伙伴", createdAt: "2026-12-02T08:00:00Z" },
];

type ListProps = Parameters<typeof AgentChatList>[0];

function renderList(overrides: Partial<ListProps> = {}) {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
      <AgentChatList
        agents={AGENTS}
        selectedAgentId={null}
        onSelect={vi.fn()}
        {...overrides}
      />
    </NextIntlClientProvider>,
  );
}

describe("AgentChatList agent 聊天列表", () => {
  it("列表项呈现名称与首字头像", () => {
    renderList();

    expect(screen.getByRole("option", { name: "学习规划师" })).toBeDefined();
    expect(screen.getByRole("option", { name: "答疑伙伴" })).toBeDefined();
    // 头像为首字符占位(aria-hidden,装饰性)
    const avatars = screen.getAllByText("学").length;
    expect(avatars).toBeGreaterThanOrEqual(1);
  });

  it("空清单呈现空态文案", () => {
    renderList({ agents: [] });

    expect(
      screen.getByText("暂无可用的学习伙伴,请联系管理员"),
    ).toBeDefined();
    expect(screen.queryByRole("option")).toBeNull();
  });

  it("选中项 aria-selected 置真,未选中项置假", () => {
    renderList({ selectedAgentId: "agt-1" });

    expect(
      screen
        .getByRole("option", { name: "学习规划师" })
        .getAttribute("aria-selected"),
    ).toBe("true");
    expect(
      screen
        .getByRole("option", { name: "答疑伙伴" })
        .getAttribute("aria-selected"),
    ).toBe("false");
  });

  it("点选即聊:点击列表项触发 onSelect 携 agent id 上抛", () => {
    const onSelect = vi.fn();
    renderList({ onSelect });

    fireEvent.click(screen.getByRole("option", { name: "答疑伙伴" }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith("agt-2");
  });

  it("超长名称单行截断", () => {
    const longName = "这是一个非常非常长的伙伴名称用于演示单行截断效果";
    renderList({
      agents: [{ id: "agt-long", name: longName, createdAt: "" }],
    });

    const option = screen.getByRole("option", { name: longName });
    expect(option.textContent).toContain(longName);
    expect(option.querySelector(".truncate")).not.toBeNull();
  });

  it("方向键在行间移动焦点(视觉顺序连续)", () => {
    renderList();

    const first = screen.getByRole("option", { name: "学习规划师" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowDown" });

    expect(document.activeElement).toBe(
      screen.getByRole("option", { name: "答疑伙伴" }),
    );
  });
});
