"use client";

/**
 * 计划视图组合层:订阅计划 store 读域,装配计划切换器、派生区间头、
 * 成员条目线性时间轴与收纳弹层;写路径编排经 store 动作,本层无直接请求。
 */
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { usePlanStore } from "@/feature/plan/presentation/store";

import { CollectEntryModal } from "./CollectEntryModal";
import { PlanEntryCard } from "./PlanEntryCard";
import { PlanSwitcherBar } from "./PlanSwitcherBar";

type PlanViewProps = {
  /** 当前选中计划 id,null 即未选中(切换器自担空态)。 */
  planId: string | null;
  /** 切回日历视图新建日程(页内视图切换由页面编排)。 */
  onNewEntry?: () => void;
};

export function PlanView({ planId, onNewEntry }: PlanViewProps) {
  const t = useTranslations("plan");
  const plans = usePlanStore((s) => s.plans);
  const planEntries = usePlanStore((s) => s.planEntries);
  const loadError = usePlanStore((s) => s.loadError);
  const collectCandidates = usePlanStore((s) => s.collectCandidates);
  const collectLoading = usePlanStore((s) => s.collectLoading);
  const loadPlans = usePlanStore((s) => s.loadPlans);
  const load = usePlanStore((s) => s.load);
  const collectEntry = usePlanStore((s) => s.collectEntry);
  const loadCollectCandidates = usePlanStore((s) => s.loadCollectCandidates);
  const [collectOpen, setCollectOpen] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  useEffect(() => {
    if (planId !== null) void load(planId);
  }, [planId, load]);

  const openCollect = (): void => {
    setCollectOpen(true);
    void loadCollectCandidates();
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <PlanSwitcherBar
        plans={plans ?? []}
        currentPlanId={planId}
        onSelect={(selectedId) => void load(selectedId)}
        onCreate={() => {
          // TODO:新建计划编排(createPlan)落地
        }}
        onRename={() => {
          // TODO:重命名编排(renamePlan)落地
        }}
        onDelete={() => {
          // TODO:删除编排(deletePlan + 写后失效)落地
        }}
      />
      {planEntries === null ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          {loadError ? t("view.loadFailed") : t("view.loading")}
        </p>
      ) : (
        <>
          <div className="flex items-baseline gap-3">
            <h3 className="text-lg font-semibold">{planEntries.plan.name}</h3>
            {planEntries.plan.range !== null ? (
              <span className="text-sm text-muted-foreground">
                {t("view.rangeLabel", {
                  start: planEntries.plan.range.start,
                  end: planEntries.plan.range.end,
                })}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onNewEntry}
            >
              {t("view.newEntry")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={openCollect}
            >
              {t("view.openCollect")}
            </Button>
          </div>
          {planEntries.entries.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t("view.emptyHint")}
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {planEntries.entries.map((entry) => (
                <PlanEntryCard
                  key={entry.id}
                  entry={entry}
                  removing={removingId === entry.id}
                  onRemove={() => {
                    // TODO:移出编排(removePlanEntry)落地
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}
      <CollectEntryModal
        open={collectOpen}
        candidates={collectCandidates ?? []}
        candidatesLoading={collectLoading}
        onCollect={(entryId) => {
          if (planId !== null) void collectEntry(planId, entryId);
        }}
        onClose={() => setCollectOpen(false)}
      />
    </div>
  );
}
