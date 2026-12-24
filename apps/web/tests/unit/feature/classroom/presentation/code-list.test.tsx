/**
 * 代码列表组件测试:名称呈现、选中态(aria-selected)、点选回调、ARIA
 * 命名契约。纯展示组件经 props 注入,文案走 classroom 命名空间 i18n。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import type { ClassroomCodeListItem } from "@/feature/classroom/validation";
import { CodeList } from "@/feature/classroom/presentation/components/code-list";
import classroomMessages from "@/share/locales/zh-CN/classroom.json";

afterEach(cleanup);

function item(id: string, name: string): ClassroomCodeListItem {
  return {
    id,
    name,
    language: "python",
    updatedAt: "2026-12-13T00:00:00.000Z",
  };
}

function renderList(overrides?: {
  codes?: ClassroomCodeListItem[];
  selectedId?: string | null;
  onSelect?: (codeId: string) => void;
}) {
  const props = {
    codes: [item("c1", "排序练习"), item("c2", "链表反转")],
    selectedId: "c1",
    onSelect: vi.fn(),
    ...overrides,
  };
  render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ classroom: classroomMessages }}
    >
      <CodeList {...props} />
    </NextIntlClientProvider>,
  );
  return props;
}

describe("CodeList 代码列表", () => {
  it("全部名下代码在场,名称逐字呈现", () => {
    renderList();

    expect(screen.getByTestId("code-item-c1").textContent).toBe("排序练习");
    expect(screen.getByTestId("code-item-c2").textContent).toBe("链表反转");
  });

  it("列表 ARIA 命名逐字(ARIA 契约锚)", () => {
    renderList();

    const list = screen.getByTestId("code-list");
    expect(list.getAttribute("aria-label")).toBe("代码列表");
    expect(list.getAttribute("role")).toBe("listbox");
  });

  it("选中份 aria-selected=true,其余为 false(SC-02 选中态)", () => {
    renderList();

    expect(
      screen.getByTestId("code-item-c1").getAttribute("aria-selected"),
    ).toBe("true");
    expect(
      screen.getByTestId("code-item-c2").getAttribute("aria-selected"),
    ).toBe("false");
  });

  it("点选某份回调携带该份 id(SC-02 点选切换)", () => {
    const props = renderList();

    screen
      .getByTestId("code-item-c2")
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(props.onSelect).toHaveBeenCalledWith("c2");
  });

  it("空列表:仅渲染列表容器,无列表项(空态呈现归页面组合层)", () => {
    renderList({ codes: [], selectedId: null });

    expect(screen.getByTestId("code-list")).toBeDefined();
    expect(screen.queryByTestId("code-item-c1")).toBeNull();
  });
});
