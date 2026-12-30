/**
 * Tooltip 基元测试：Provider 包裹下 trigger 渲染与组合结构。
 * 悬浮层 portal 的定位/动画归 radix，不在此断言。
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Tooltip, TooltipProvider, TooltipTrigger } from "@/components/overlay/tooltip";

afterEach(() => {
  cleanup();
});

describe("Tooltip(src/components/tooltip)", () => {
  it("① Provider 包裹下 trigger 携带 data-slot 且文本在场", () => {
    render(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger>悬停</TooltipTrigger>
        </Tooltip>
      </TooltipProvider>,
    );

    const trigger = screen.getByText("悬停");
    expect(trigger.getAttribute("data-slot")).toBe("tooltip-trigger");
  });
});
