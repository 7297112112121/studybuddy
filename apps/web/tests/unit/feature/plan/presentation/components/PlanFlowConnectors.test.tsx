/**
 * PlanFlowConnectors 纯展示测试:证空连接不渲染、有连接逐个绘制线路径与
 * 箭头路径且叠层对辅助技术隐藏。
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { PlanFlowConnectors } from "@/feature/plan/presentation/components/PlanFlowConnectors";

afterEach(cleanup);

describe("PlanFlowConnectors:渲染", () => {
  it("无连接 → 不渲染任何内容", () => {
    const { container } = render(<PlanFlowConnectors connectors={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("有连接 → 每条绘线路径与箭头路径,叠层 aria-hidden", () => {
    const { container } = render(
      <PlanFlowConnectors
        connectors={[
          {
            id: "0-1",
            kind: "inline",
            linePath: "M 100 40 L 124 40",
            arrowPath: "M 132 40 L 124 36 L 124 44 Z",
          },
          {
            id: "3-4",
            kind: "wrap",
            linePath: "M 496 40 L 512 40",
            arrowPath: "M 0 152 L -8 148 L -8 156 Z",
          },
        ]}
      />,
    );
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelectorAll("path")).toHaveLength(4);
    expect(svg?.querySelector("path")?.getAttribute("d")).toBe(
      "M 100 40 L 124 40",
    );
  });
});
