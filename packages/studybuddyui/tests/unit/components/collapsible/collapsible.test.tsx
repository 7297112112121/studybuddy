/**
 * Collapsible 基元测试：开合态下 content 的 hidden 承载。
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/collapsible/collapsible";

afterEach(() => {
  cleanup();
});

describe("Collapsible(src/components/collapsible)", () => {
  it("① open 时 content 可见且 trigger 携带 data-slot", () => {
    render(
      <Collapsible open>
        <CollapsibleTrigger>展开</CollapsibleTrigger>
        <CollapsibleContent>内容</CollapsibleContent>
      </Collapsible>,
    );

    expect(screen.getByText("展开").getAttribute("data-slot")).toBe(
      "collapsible-trigger",
    );
    expect(screen.getByText("内容").getAttribute("hidden")).toBeNull();
  });

  it("② 非 open 时 content 挂 closed 态且文本不渲染", () => {
    const { container } = render(
      <Collapsible>
        <CollapsibleContent>内容</CollapsibleContent>
      </Collapsible>,
    );

    const content = container.querySelector("[data-slot='collapsible-content']");
    expect(content?.getAttribute("data-state")).toBe("closed");
    expect(content?.textContent).toBe("");
  });
});
