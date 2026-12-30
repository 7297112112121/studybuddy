/**
 * Card 基元测试：卡面结构 slot 承载与类名合并。
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Card, CardContent, CardTitle } from "@/components/card/card";

afterEach(() => {
  cleanup();
});

describe("Card(src/components/card)", () => {
  it("① 渲染卡面容器并携带 bg-card 类与 data-slot", () => {
    const { getByText } = render(<Card>卡内容</Card>);

    const card = getByText("卡内容");
    expect(card.getAttribute("data-slot")).toBe("card");
    expect(card.className).toContain("bg-card");
    expect(card.className).toContain("rounded-xl");
  });

  it("② CardTitle 与 CardContent 携带各自 data-slot", () => {
    const { getByText } = render(
      <Card>
        <CardTitle>标题</CardTitle>
        <CardContent>正文</CardContent>
      </Card>,
    );

    expect(getByText("标题").getAttribute("data-slot")).toBe("card-title");
    expect(getByText("正文").getAttribute("data-slot")).toBe("card-content");
  });

  it("③ 传入 className 与基元类合并而非覆盖", () => {
    const { getByText } = render(<Card className="gap-2">卡内容</Card>);

    const card = getByText("卡内容");
    expect(card.className).toContain("gap-2");
    expect(card.className).toContain("rounded-xl");
  });
});
