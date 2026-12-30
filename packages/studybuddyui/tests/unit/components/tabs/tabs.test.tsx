/**
 * Tabs 基元测试：受控选中态 aria 承载、非选中 content 隐藏。
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/tabs/tabs";

afterEach(() => {
  cleanup();
});

describe("Tabs(src/components/tabs)", () => {
  it("① defaultValue 命中 trigger aria-selected 且选中 content 可见", () => {
    render(
      <Tabs defaultValue="a">
        <TabsList>
          <TabsTrigger value="a">标签一</TabsTrigger>
          <TabsTrigger value="b">标签二</TabsTrigger>
        </TabsList>
        <TabsContent value="a">内容一</TabsContent>
        <TabsContent value="b">内容二</TabsContent>
      </Tabs>,
    );

    const triggerA = screen.getByText("标签一");
    expect(triggerA.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("内容一").getAttribute("hidden")).toBeNull();
    // radix 非选中 content 直接卸载（未 forceMount）
    expect(screen.queryByText("内容二")).toBeNull();
  });

  it("② TabsList 默认变体挂 bg-muted 类", () => {
    render(
      <Tabs defaultValue="a">
        <TabsList>
          <TabsTrigger value="a">标签一</TabsTrigger>
        </TabsList>
      </Tabs>,
    );

    expect(screen.getByText("标签一").parentElement?.className).toContain(
      "bg-muted",
    );
  });
});
