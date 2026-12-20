"use client";

/**
 * 计划视图卡片流连接箭头(纯展示):绝对定位 SVG 叠层,按几何 hook 产出的
 * 路径绘制行内直线与行尾折返曲线及实心箭头,不拦截指针事件。
 */
import type { PlanFlowConnector } from "./usePlanFlowGeometry";

type PlanFlowConnectorsProps = {
  connectors: PlanFlowConnector[];
};

export function PlanFlowConnectors({ connectors }: PlanFlowConnectorsProps) {
  if (connectors.length === 0) return null;

  return (
    <svg
      className="pointer-events-none absolute inset-0 size-full overflow-visible text-muted-foreground"
      aria-hidden="true"
    >
      {connectors.map((connector) => (
        <g key={connector.id}>
          <path
            d={connector.linePath}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d={connector.arrowPath} fill="currentColor" />
        </g>
      ))}
    </svg>
  );
}
