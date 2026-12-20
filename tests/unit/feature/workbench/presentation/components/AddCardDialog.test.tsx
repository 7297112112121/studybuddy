/**
 * 添加卡片弹窗测试(AddCardDialog.tsx):仅列出未添加卡片(已在列表不出现,
 * AF-06)、点击添加回调类型、全部已添加时提示(AC-5/BR-03)。
 */
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import AddCardDialog from "@/feature/workbench/presentation/components/AddCardDialog";
import workbenchMessages from "@/share/locales/zh-CN/workbench.json";

afterEach(cleanup);

function renderDialog(overrides?: {
  open?: boolean;
  addableCards?: Parameters<typeof AddCardDialog>[0]["addableCards"];
}) {
  const props = {
    open: true,
    onOpenChange: vi.fn(),
    addableCards: [
      {
        type: "recent_classroom" as const,
        title: "最近课堂",
        description: "查看上次打开的课堂代码名称与语言",
      },
      {
        type: "recommended_practice" as const,
        title: "推荐练习",
        description: "按最近新增题目的章节推荐练习",
      },
    ],
    onAdd: vi.fn(),
    ...overrides,
  };
  render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ workbench: workbenchMessages }}
    >
      <AddCardDialog {...props} />
    </NextIntlClientProvider>,
  );
  return props;
}

describe("AddCardDialog 添加卡片弹窗", () => {
  it("打开时列出未添加卡片,点击添加回调卡片类型", () => {
    const props = renderDialog();

    expect(screen.getByText("选择要添加到工作台的卡片")).toBeDefined();
    expect(screen.getByText("最近课堂")).toBeDefined();
    expect(screen.getByText("推荐练习")).toBeDefined();

    screen.getByTestId("add-card-recommended_practice").click();
    expect(props.onAdd).toHaveBeenCalledWith("recommended_practice");
  });

  it("全部卡片都已添加:提示无更多可添加卡片", () => {
    renderDialog({ addableCards: [] });

    expect(screen.getByText("所有卡片都已添加")).toBeDefined();
  });
});
