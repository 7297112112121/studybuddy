"use client";

/**
 * 计划切换器(纯展示 + 回调上抛):名下计划横向胶囊条,承载新建入口与
 * 选中计划的行内重命名、删除二次确认;订阅与写编排由计划视图组合层承担。
 */
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PlanView } from "@/feature/plan/validation";

import PlanDeleteDialog from "./PlanDeleteDialog";
import { usePlanSwitcherBar } from "./usePlanSwitcherBar";

type PlanSwitcherBarProps = {
  plans: PlanView[];
  currentPlanId: string | null;
  onSelect: (planId: string) => void;
  onCreate: () => void;
  onRename: (planId: string, name: string) => void;
  onDelete: (planId: string) => void;
};

export function PlanSwitcherBar({
  plans,
  currentPlanId,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: PlanSwitcherBarProps) {
  const t = useTranslations("plan");
  const {
    renamingId,
    renameDraft,
    setRenameDraft,
    startRename,
    confirmRename,
    deletingId,
    setDeletingId,
    closeDelete,
    confirmDelete,
  } = usePlanSwitcherBar({ onRename, onDelete });

  if (plans.length === 0) {
    return (
      <div className="flex h-12 items-center gap-3">
        <span className="text-sm text-muted-foreground">
          {t("switcher.emptyHint")}
        </span>
        <Button type="button" size="sm" onClick={onCreate}>
          {t("switcher.emptyCreate")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-12 items-center gap-2 overflow-x-auto">
      {plans.map((plan) => {
        const selected = plan.id === currentPlanId;
        return (
          <div key={plan.id} className="group flex shrink-0 items-center">
            <button
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onSelect(plan.id)}
              className={`rounded-full px-4 py-1.5 text-sm transition-colors ${
                selected
                  ? "bg-primary text-primary-foreground"
                  : "text-foreground hover:bg-muted"
              }`}
            >
              {plan.name}
            </button>
            {selected ? (
              <span className="flex items-center opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                <button
                  type="button"
                  aria-label={t("switcher.rename", { name: plan.name })}
                  onClick={() => startRename(plan.id, plan.name)}
                  className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Pencil className="size-3.5" strokeWidth={1.5} aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={t("switcher.delete", { name: plan.name })}
                  onClick={() => setDeletingId(plan.id)}
                  className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                >
                  <Trash2 className="size-3.5" strokeWidth={1.5} aria-hidden />
                </button>
              </span>
            ) : null}
          </div>
        );
      })}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onCreate}
        className="ml-1 shrink-0"
      >
        <Plus strokeWidth={1.5} aria-hidden />
        {t("switcher.create")}
      </Button>
      {renamingId !== null ? (
        <div className="ml-2 flex shrink-0 items-center gap-2">
          <Label htmlFor="plan-rename-input">{t("switcher.renameLabel")}</Label>
          <Input
            id="plan-rename-input"
            value={renameDraft}
            onChange={(event) => setRenameDraft(event.target.value)}
            className="h-8 w-40"
          />
          <Button type="button" size="sm" onClick={confirmRename}>
            {t("switcher.renameConfirm")}
          </Button>
        </div>
      ) : null}
      <PlanDeleteDialog
        open={deletingId !== null}
        onClose={closeDelete}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
