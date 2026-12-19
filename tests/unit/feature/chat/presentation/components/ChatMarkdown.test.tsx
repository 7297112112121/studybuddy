/**
 * ChatMarkdown 组件测试(零桩直测):助手气泡 GFM 表格、横向滚动容器、代码块
 * 语言标签、删除线/待办清单/自动链接渲染与裸 HTML 转义。
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import ChatMarkdown from "@/feature/chat/presentation/components/ChatMarkdown";

afterEach(() => {
  cleanup();
});

describe("ChatMarkdown", () => {
  it("助手消息含 GFM 表格时渲染表头与单元格且不露原始分隔行", () => {
    const { container } = render(
      <ChatMarkdown
        text={[
          "| 日期 | 内容 |",
          "| --- | --- |",
          "| 12-21 | 学 JDBC 封装 |",
        ].join("\n")}
      />,
    );

    expect(container.querySelector("table")).not.toBeNull();
    expect(container.querySelector("thead th")?.textContent).toBe("日期");
    expect(container.querySelector("tbody td")?.textContent).toBe("12-21");
    expect(container.textContent).not.toContain("| --- |");
  });

  it("超宽 GFM 表格由横向滚动容器包裹", () => {
    const { container } = render(
      <ChatMarkdown text={"| 列一 | 列二 |\n| --- | --- |\n| 甲 | 乙 |"} />,
    );

    const table = container.querySelector("table");
    expect(table?.parentElement?.className ?? "").toContain("overflow-x-auto");
  });

  it("围栏代码块带语言名时显示语言标签，无语言名时不显示", () => {
    const { container } = render(
      <ChatMarkdown
        text={[
          "```java",
          "int a = 1;",
          "```",
          "",
          "```",
          "let b = 2;",
          "```",
        ].join("\n")}
      />,
    );

    const pres = container.querySelectorAll("pre");
    expect(pres).toHaveLength(2);
    expect(pres[0].textContent).toContain("java");
    expect(pres[0].textContent).toContain("int a = 1;");
    expect(pres[1].textContent).not.toContain("java");
    expect(pres[1].textContent).toContain("let b = 2;");
  });

  it("删除线语法渲染为带删除线的文字", () => {
    const { container } = render(<ChatMarkdown text="旧计划~~已取消~~" />);

    expect(container.querySelector("del")?.textContent).toBe("已取消");
  });

  it("待办清单渲染为只读勾选框并保留勾选状态", () => {
    const { container } = render(
      <ChatMarkdown text={"- [x] 已完成\n- [ ] 待完成"} />,
    );

    const boxes = container.querySelectorAll<HTMLInputElement>(
      'input[type="checkbox"]',
    );
    expect(boxes).toHaveLength(2);
    expect(boxes[0].checked).toBe(true);
    expect(boxes[1].checked).toBe(false);
    expect(boxes[0].disabled).toBe(true);
  });

  it("裸网址文本渲染为可点击的外链", () => {
    const { container } = render(
      <ChatMarkdown text="访问 https://example.com 查看" />,
    );

    const link = container.querySelector("a");
    expect(link?.getAttribute("href")).toBe("https://example.com");
    expect(link?.textContent).toBe("https://example.com");
    expect(link?.getAttribute("target")).toBe("_blank");
    expect(link?.getAttribute("rel")).toBe("noreferrer");
  });

  it("GFM 表格单元格中的裸 HTML 转义为文本不进入 DOM", () => {
    const { container } = render(
      <ChatMarkdown
        text={[
          "| 列 |",
          "| --- |",
          '| <img src="x" onerror="alert(1)"> |',
        ].join("\n")}
      />,
    );

    expect(container.querySelector("table")).not.toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("td")?.textContent).toContain("<img");
  });
});
