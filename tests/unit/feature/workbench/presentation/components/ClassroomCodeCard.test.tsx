/**
 * 课堂代码卡片内容测试(ClassroomCodeCard.tsx):只读代码展示(名称/语言/
 * 内容经 CodeViewer 注入)、去课堂运行定位入口、空态入口与失败态重试;
 * 卡片内无编辑/保存操作(AC-2/AC-3/AC-4/AC-5/AC-6)。
 */
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import ClassroomCodeCard from "@/feature/workbench/presentation/components/ClassroomCodeCard";
import type { ClassroomCodeView } from "@/feature/classroom/validation";
import workbenchMessages from "@/share/locales/zh-CN/workbench.json";

const viewerProps = vi.hoisted(() => ({
  last: null as { content: string; language: string } | null,
}));

vi.mock("@/feature/classroom/presentation/components/code-viewer", () => ({
  CodeViewer: (props: { content: string; language: string }) => {
    viewerProps.last = props;
    return <div data-testid="code-viewer">{props.content}</div>;
  },
}));

const CODE_VIEW: ClassroomCodeView = {
  id: "c2",
  name: "链表反转",
  content: "console.log(1)",
  language: "javascript",
  updatedAt: "2026-12-14T00:00:00.000Z",
};

afterEach(() => {
  viewerProps.last = null;
  cleanup();
});

function renderCard(
  overrides?: Partial<Parameters<typeof ClassroomCodeCard>[0]>,
) {
  const props = {
    status: "ready" as const,
    code: CODE_VIEW,
    onRetry: vi.fn(),
    ...overrides,
  };
  render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ workbench: workbenchMessages }}
    >
      <ClassroomCodeCard {...props} />
    </NextIntlClientProvider>,
  );
  return props;
}

describe("ClassroomCodeCard 课堂代码卡片内容", () => {
  it("有代码:呈现名称、语言与只读代码,提供去课堂运行定位入口且无编辑保存操作", () => {
    renderCard();

    expect(screen.getByText("链表反转")).toBeDefined();
    expect(screen.getByText("JavaScript")).toBeDefined();
    expect(screen.getByTestId("code-viewer").textContent).toBe(
      "console.log(1)",
    );
    expect(viewerProps.last).toEqual({
      content: "console.log(1)",
      language: "javascript",
    });
    const link = screen.getByRole("link", { name: "去课堂运行" });
    expect(link.getAttribute("href")).toBe("/classroom?codeId=c2");
    expect(screen.queryByRole("button", { name: "保存" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("名下无代码:空态文案与前往我的课堂入口", () => {
    renderCard({ code: null });

    expect(screen.getByText("还没有课堂代码")).toBeDefined();
    const link = screen.getByRole("link", { name: "前往我的课堂" });
    expect(link.getAttribute("href")).toBe("/classroom");
  });

  it("读取失败:失败文案与重试按钮触发回调", () => {
    const props = renderCard({ status: "error", code: null });

    expect(screen.getByText("读取失败,请重试")).toBeDefined();
    screen.getByRole("button", { name: "重试" }).click();
    expect(props.onRetry).toHaveBeenCalledOnce();
  });
});
