"use client";

/**
 * 计划视图卡片流网格(组合层):固定四列按序流式排布成员卡片、行高均分
 * 剩余高度,叠挂连接箭头层;测量与几何由 usePlanFlowGeometry 承担。
 */
import type { PlanEntryView } from "@/feature/plan/validation";

import { PlanEntryCard } from "./PlanEntryCard";
import { PlanFlowConnectors } from "./PlanFlowConnectors";
import { PLAN_FLOW_COLUMNS, usePlanFlowGeometry } from "./usePlanFlowGeometry";

type PlanEntryFlowGridProps = {
  entries: PlanEntryView[];
  removingId: string | null;
  onRemove: (entryId: string) => void;
};

export function PlanEntryFlowGrid({
  entries,
  removingId,
  onRemove,
}: PlanEntryFlowGridProps) {
  const { containerRef, connectors } = usePlanFlowGeometry(entries.length);
  const rowCount = Math.ceil(entries.length / PLAN_FLOW_COLUMNS);

  return (
    <div
      ref={containerRef}
      className="relative grid min-h-0 flex-1 grid-cols-4 gap-x-8 gap-y-8"
      style={{ gridTemplateRows: `repeat(${rowCount}, minmax(0, 1fr))` }}
    >
      {entries.map((entry) => (
        <div key={entry.id} data-plan-flow-card="" className="min-h-0 min-w-0">
          <PlanEntryCard
            entry={entry}
            removing={removingId === entry.id}
            onRemove={onRemove}
          />
        </div>
      ))}
      <PlanFlowConnectors connectors={connectors} />
    </div>
  );
}
