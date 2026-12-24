"use client";

/**
 * 计划视图卡片流连接箭头几何:按卡片实际 DOM 矩形派生相邻条目连接线
 * (行内水平直线、行尾折返绕行曲线),ResizeObserver 跟随容器与卡片尺寸
 * 变化重算;纯计算部分 buildPlanFlowConnectors 独立导出供单测。
 */
import { useEffect, useRef, useState, type RefObject } from "react";

/** 卡片流固定列数。 */
export const PLAN_FLOW_COLUMNS = 4;

/** 行尾折返线在卡片外侧的绕行外扩距离(px)。 */
const WRAP_BULGE = 16;
/** 折线转角圆角半径上限(px)。 */
const CORNER_RADIUS = 12;
/** 箭头三角长度(px)。 */
const ARROW_LENGTH = 8;
/** 箭头三角半宽(px)。 */
const ARROW_HALF_WIDTH = 4;

/** 相对网格容器的卡片矩形。 */
export type PlanFlowCardRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/** 相邻两张卡片间一条连接箭头(SVG 路径)。 */
export type PlanFlowConnector = {
  id: string;
  kind: "inline" | "wrap";
  linePath: string;
  arrowPath: string;
};

type Point = { x: number; y: number };

/** 作用:由有序卡片矩形派生全部相邻连接箭头,末卡之后不画。 */
export function buildPlanFlowConnectors(
  rects: PlanFlowCardRect[],
): PlanFlowConnector[] {
  const connectors: PlanFlowConnector[] = [];
  for (let index = 0; index + 1 < rects.length; index++) {
    const from = rects[index];
    const to = rects[index + 1];
    const startY = (from.top + from.bottom) / 2;
    const endY = (to.top + to.bottom) / 2;
    const tipX = to.left;
    const lineEndX = tipX - ARROW_LENGTH;
    const id = `${index}-${index + 1}`;
    // 行内相邻:直线(行高不齐时以 S 曲线缓接)
    if ((index + 1) % PLAN_FLOW_COLUMNS !== 0) {
      const midX = (from.right + to.left) / 2;
      const linePath =
        Math.abs(startY - endY) < 0.5
          ? `M ${round(from.right)} ${round(startY)} L ${round(lineEndX)} ${round(endY)}`
          : `M ${round(from.right)} ${round(startY)} C ${round(midX)} ${round(startY)} ${round(midX)} ${round(endY)} ${round(lineEndX)} ${round(endY)}`;
      connectors.push({
        id,
        kind: "inline",
        linePath,
        arrowPath: arrowPath(tipX, endY),
      });
      continue;
    }
    // 行尾折返:右出 → 外侧转向下 → 行间距中线横穿向左 → 转向下 → 进次行首卡左侧
    const gapY = (from.bottom + to.top) / 2;
    const linePath = roundedPolylinePath(
      [
        { x: from.right, y: startY },
        { x: from.right + WRAP_BULGE, y: startY },
        { x: from.right + WRAP_BULGE, y: gapY },
        { x: to.left - WRAP_BULGE, y: gapY },
        { x: to.left - WRAP_BULGE, y: endY },
        { x: lineEndX, y: endY },
      ],
      CORNER_RADIUS,
    );
    connectors.push({
      id,
      kind: "wrap",
      linePath,
      arrowPath: arrowPath(tipX, endY),
    });
  }
  return connectors;
}

/** 箭头三角路径:尖端落在目标卡左边缘中点,指向右。 */
function arrowPath(tipX: number, tipY: number): string {
  return `M ${round(tipX)} ${round(tipY)} L ${round(tipX - ARROW_LENGTH)} ${round(tipY - ARROW_HALF_WIDTH)} L ${round(tipX - ARROW_LENGTH)} ${round(tipY + ARROW_HALF_WIDTH)} Z`;
}

/** 圆角折线路径:每个内拐点以二次曲线倒圆角,半径受相邻段长约束。 */
function roundedPolylinePath(points: Point[], radius: number): string {
  if (points.length < 2) return "";
  let d = `M ${round(points[0].x)} ${round(points[0].y)}`;
  for (let index = 1; index < points.length - 1; index++) {
    const previous = points[index - 1];
    const corner = points[index];
    const next = points[index + 1];
    const cornerRadius = Math.min(
      radius,
      distance(previous, corner) / 2,
      distance(corner, next) / 2,
    );
    const before = stepToward(corner, previous, cornerRadius);
    const after = stepToward(corner, next, cornerRadius);
    d += ` L ${round(before.x)} ${round(before.y)} Q ${round(corner.x)} ${round(corner.y)} ${round(after.x)} ${round(after.y)}`;
  }
  const last = points[points.length - 1];
  return `${d} L ${round(last.x)} ${round(last.y)}`;
}

function stepToward(from: Point, to: Point, amount: number): Point {
  const length = distance(from, to);
  if (length === 0) return from;
  const ratio = amount / length;
  return {
    x: from.x + (to.x - from.x) * ratio,
    y: from.y + (to.y - from.y) * ratio,
  };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** 作用:测量网格容器与卡片矩形并产出连接箭头几何,条目数变化时重新观察。 */
export function usePlanFlowGeometry(entryCount: number): {
  containerRef: RefObject<HTMLDivElement | null>;
  connectors: PlanFlowConnector[];
} {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [connectors, setConnectors] = useState<PlanFlowConnector[]>([]);

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) return;
    let frame = 0;

    const measure = (): void => {
      frame = 0;
      const containerRect = container.getBoundingClientRect();
      const cards = container.querySelectorAll<HTMLElement>(
        "[data-plan-flow-card]",
      );
      if (containerRect.width === 0 || cards.length === 0) {
        setConnectors([]);
        return;
      }
      const rects: PlanFlowCardRect[] = [];
      for (const card of cards) {
        const rect = card.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          setConnectors([]);
          return;
        }
        rects.push({
          left: rect.left - containerRect.left,
          top: rect.top - containerRect.top,
          right: rect.right - containerRect.left,
          bottom: rect.bottom - containerRect.top,
        });
      }
      setConnectors(buildPlanFlowConnectors(rects));
    };

    const schedule = (): void => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(measure);
    };

    measure();
    const observer = new ResizeObserver(schedule);
    observer.observe(container);
    for (const card of container.querySelectorAll<HTMLElement>(
      "[data-plan-flow-card]",
    )) {
      observer.observe(card);
    }
    return () => {
      observer.disconnect();
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [entryCount]);

  return { containerRef, connectors };
}
