"use client";

/**
 * 计划成员条目卡(纯展示):信息行(日期 + 时间徽标,无时间呈未定时间徽标)、
 * 标题与移出钮三段纵列;移出编排由计划视图组合层承担,本层只上抛条目 id。
 */
import { ListMinus } from "lucide-react";
import { useTranslations } from "next-intl";

import type { PlanEntryView } from "@/feature/plan/validation";
import { formatPlanEntryTime } from "../../domain/linear";

type PlanEntryCardProps = {
  entry: PlanEntryView;
  /** 移出提交中:禁用移出钮防重复触发。 */
  removing?: boolean;
  onRemove: (entryId: string) => void;
};

export function PlanEntryCard({
  entry,
  removing = false,
  onRemove,
}: PlanEntryCardProps) {
  const t = useTranslations("plan");
  const timeText = formatPlanEntryTime(entry);

  return (
    <div className="flex h-full w-full min-h-0 flex-col gap-2 overflow-hidden rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">{entry.date}</span>
        {timeText === null ? (
          <span className="rounded-full bg-[#5B5BD6]/10 px-2 py-0.5 text-xs text-[#5B5BD6]">
            {t("entryCard.unsetTime")}
          </span>
        ) : (
          <span className="rounded-full bg-[#5B5BD6]/10 px-2 py-0.5 text-xs text-[#5B5BD6]">
            {timeText}
          </span>
        )}
      </div>
      <p className="line-clamp-2 text-sm font-medium">{entry.title}</p>
      <div className="flex justify-end">
        <button
          type="button"
          aria-label={t("entryCard.remove")}
          disabled={removing}
          onClick={() => onRemove(entry.id)}
          className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
        >
          <ListMinus className="size-4" strokeWidth={1.5} aria-hidden />
        </button>
      </div>
    </div>
  );
}
