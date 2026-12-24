/**
 * 卡片流连接箭头几何测试:证相邻连接数、固定四列行内/行尾折返分流、
 * 折返线绕行方向与箭头落点(纯函数,不涉 DOM)。
 */
import { describe, expect, it } from "vitest";

import {
  buildPlanFlowConnectors,
  PLAN_FLOW_COLUMNS,
  type PlanFlowCardRect,
} from "@/feature/plan/presentation/components/usePlanFlowGeometry";

const CARD_WIDTH = 100;
const CARD_HEIGHT = 80;
const GAP = 32;

/** 构造 rows×cols 网格卡片矩形(四列固定)。 */
function buildRects(count: number): PlanFlowCardRect[] {
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / PLAN_FLOW_COLUMNS);
    const column = index % PLAN_FLOW_COLUMNS;
    const left = column * (CARD_WIDTH + GAP);
    const top = row * (CARD_HEIGHT + GAP);
    return {
      left,
      top,
      right: left + CARD_WIDTH,
      bottom: top + CARD_HEIGHT,
    };
  });
}

describe("buildPlanFlowConnectors:连接数与类型分流", () => {
  it("单卡无边;多卡连接数等于卡片数减一,末卡之后不画", () => {
    expect(buildPlanFlowConnectors(buildRects(1))).toEqual([]);
    expect(buildPlanFlowConnectors(buildRects(2))).toHaveLength(1);
    expect(buildPlanFlowConnectors(buildRects(9))).toHaveLength(8);
  });

  it("9 卡 → 每行 3 条行内 + 行尾 1 条折返,末行不足满行不折返", () => {
    const connectors = buildPlanFlowConnectors(buildRects(9));
    expect(connectors.map((connector) => connector.kind)).toEqual([
      "inline",
      "inline",
      "inline",
      "wrap",
      "inline",
      "inline",
      "inline",
      "wrap",
    ]);
  });
});

describe("buildPlanFlowConnectors:路径几何", () => {
  it("行内直连:左卡右缘中点 → 右卡左缘箭头尖端", () => {
    const [connector] = buildPlanFlowConnectors(buildRects(2));
    expect(connector.linePath).toBe("M 100 40 L 124 40");
    expect(connector.arrowPath).toBe("M 132 40 L 124 36 L 124 44 Z");
  });

  it("行尾折返:右出外扩 → 行间距中线横穿 → 进次行首卡左侧且箭头向右", () => {
    const connectors = buildPlanFlowConnectors(buildRects(5));
    const wrap = connectors[3];
    expect(wrap.kind).toBe("wrap");
    expect(wrap.linePath.startsWith("M 496 40 ")).toBe(true);
    expect(wrap.linePath).toContain(" 96");
    expect(wrap.linePath.endsWith("L -8 152")).toBe(true);
    expect(wrap.arrowPath).toBe("M 0 152 L -8 148 L -8 156 Z");
  });
});
