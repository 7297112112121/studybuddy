/**
 * 角色聊天列表测试(纯 props 驱动):两组恒呈现与空组占位、首字头像、
 * 选中态与点选上抛、组折叠(默认展开)、超长截断与方向键焦点;数据链路
 * 归 chat store 编排测试与 e2e 轨,不在此测。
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

describe("AgentChatList 角色聊天列表", () => {
  it("两组恒呈现:平台角色与用户角色组头及计数", () => {
    renderList();

    expect(screen.getByText("平台角色")).toBeDefined();
    expect(screen.getByText("用户角色")).toBeDefined();
    expect(screen.getByText("(2)")).toBeDefined();
    expect(screen.getByText("(0)")).toBeDefined();
  });

  it("列表项呈现名称与首字头像", () => {
    renderList();

    expect(screen.getByRole("option", { name: "学习规划师" })).toBeDefined();
    expect(screen.getByRole("option", { name: "答疑伙伴" })).toBeDefined();
    // 头像为首字符占位(aria-hidden,装饰性)
    const avatars = screen.getAllByText("学").length;
    expect(avatars).toBeGreaterThanOrEqual(1);
  });

  it("空清单两组空态占位各自呈现", () => {
    renderList({ agents: [] });

    expect(screen.getByText("暂无平台角色")).toBeDefined();
    expect(screen.getByText("暂无用户角色")).toBeDefined();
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

  it("组头默认展开,点击折叠收起行区,再点恢复", () => {
    renderList();

    const header = screen.getByRole("button", { name: /平台角色/ });
    expect(header.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(header);
    expect(header.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("option", { name: "学习规划师" })).toBeNull();

    fireEvent.click(header);
    expect(header.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("option", { name: "学习规划师" })).toBeDefined();
  });

  it("组头折叠不影响他组:用户角色组占位保持呈现", () => {
    renderList({ agents: [] });

    fireEvent.click(screen.getByRole("button", { name: /平台角色/ }));

    expect(screen.getByText("暂无用户角色")).toBeDefined();
  });

  it("超长名称单行截断", () => {
    const longName = "这是一个非常非常长的角色名称用于演示单行截断效果";
    renderList({
      agents: [{ id: "agt-long", name: longName, createdAt: "" }],
    });

    const option = screen.getByRole("option", { name: longName });
    expect(option.textContent).toContain(longName);
    expect(option.querySelector(".truncate")).not.toBeNull();
  });

  it("方向键在行间移动焦点(视觉顺序跨组连续)", () => {
    renderList();

    const first = screen.getByRole("option", { name: "学习规划师" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowDown" });

    expect(document.activeElement).toBe(
      screen.getByRole("option", { name: "答疑伙伴" }),
    );
  });

  it("用户角色组接入 userRoles 清单:行呈现于用户角色组且计数更新", () => {
    renderList({
      userRoles: [
        {
          agentId: "role-1",
          positionId: "00000000-0000-4000-8000-000000000001",
          name: "我的角色",
          prompt: "示例提示词",
          createdAt: "2026-12-10T00:00:00.000Z",
          updatedAt: "2026-12-10T00:00:00.000Z",
        },
      ],
    });

    expect(screen.getByRole("option", { name: "我的角色" })).toBeDefined();
    expect(screen.getByText("(1)")).toBeDefined();
  });

  it("点选用户角色行:onSelect 携框架 agent id 上抛", () => {
    const onSelect = vi.fn();
    renderList({
      userRoles: [
        {
          agentId: "role-1",
          positionId: "00000000-0000-4000-8000-000000000001",
          name: "我的角色",
          prompt: "示例提示词",
          createdAt: "2026-12-10T00:00:00.000Z",
          updatedAt: "2026-12-10T00:00:00.000Z",
        },
      ],
      onSelect,
    });

    fireEvent.click(screen.getByRole("option", { name: "我的角色" }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith("role-1");
  });
});

describe("AgentChatList 未读标记(AXY-30)", () => {
  it("unreadAgentId 指向管家行 → 该行呈现未读标记,他行不呈现", () => {
    renderList({ unreadAgentId: "agt-1" });

    const butlerRow = screen.getByRole("option", { name: "学习规划师" });
    const otherRow = screen.getByRole("option", { name: "答疑伙伴" });
    expect(
      butlerRow.querySelector('[data-testid="chat-unread-dot"]'),
    ).not.toBeNull();
    expect(
      otherRow.querySelector('[data-testid="chat-unread-dot"]'),
    ).toBeNull();
  });

  it("无未读(agentId 为 null或缺省)→ 任何行都不呈现标记", () => {
    renderList({ unreadAgentId: null });

    expect(screen.queryByTestId("chat-unread-dot")).toBeNull();
  });

  it("未读标记指向的 agent 不在清单(如管家未发布)→ 不呈现", () => {
    renderList({ unreadAgentId: "agt-missing" });

    expect(screen.queryByTestId("chat-unread-dot")).toBeNull();
  });
});
