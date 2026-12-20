/**
 * 卡片壳组件测试(WorkbenchCard.tsx):标题与内容呈现、上移/下移/移除
 * 操作按钮 ARIA 命名、首尾位禁用态与回调出参(AF-06/AC-5)。
 */
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import WorkbenchCard from "@/feature/workbench/presentation/components/WorkbenchCard";
import workbenchMessages from "@/share/locales/zh-CN/workbench.json";

afterEach(cleanup);

function renderCard(overrides?: {
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onRemove?: () => void;
}) {
  const props = {
    cardType: "today_schedule" as const,
    title: "今日安排",
    canMoveUp: false,
    canMoveDown: true,
    onMoveUp: vi.fn(),
    onMoveDown: vi.fn(),
    onRemove: vi.fn(),
    children: <p>卡片内容</p>,
    ...overrides,
  };
  render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ workbench: workbenchMessages }}
    >
      <WorkbenchCard {...props} />
    </NextIntlClientProvider>,
  );
  return props;
}

describe("WorkbenchCard 卡片壳", () => {
  it("标题与内容区在场;首张禁用上移、末张禁用下移", () => {
    renderCard({ canMoveUp: false, canMoveDown: true });

    expect(screen.getByText("今日安排")).toBeDefined();
    expect(screen.getByText("卡片内容")).toBeDefined();
    const up = screen.getByRole("button", {
      name: "上移",
    }) as HTMLButtonElement;
    const down = screen.getByRole("button", {
      name: "下移",
    }) as HTMLButtonElement;
    expect(up.disabled).toBe(true);
    expect(down.disabled).toBe(false);
  });

  it("点击上移/下移/移除分别回调对应处理函数", () => {
    const props = renderCard({ canMoveUp: true, canMoveDown: true });

    screen.getByRole("button", { name: "上移" }).click();
    screen.getByRole("button", { name: "下移" }).click();
    screen.getByRole("button", { name: "移除" }).click();

    expect(props.onMoveUp).toHaveBeenCalledOnce();
    expect(props.onMoveDown).toHaveBeenCalledOnce();
    expect(props.onRemove).toHaveBeenCalledOnce();
  });
});
