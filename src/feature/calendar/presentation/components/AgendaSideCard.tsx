"use client";

/**
 * 右栏日程合并卡：今日安排与本周未安排两视图共用一卡，顶部薄瞬态分段
 * 切换器承接视图互斥；内容体复用两面板纯展示件，数据派生与失败语义
 * 仍在页面组合层。
 */
import { useState } from "react";
import { useTranslations } from "next-intl";

import type { CalendarDisplayItem } from "@/feature/calendar/validation";

import TodayPanel from "./TodayPanel";
import UnscheduledPanel from "./UnscheduledPanel";

type AgendaSideCardProps = {
  today: string;
  /** 今天当天已安排时间的条目（页面组合层 selectTodaysSchedule 派生产物）。 */
  todayEntries: CalendarDisplayItem[];
  /** 当前查看周的无时间条目（页面组合层 selectWeekUnscheduled 派生产物）。 */
  unscheduledEntries: CalendarDisplayItem[];
  /** 导航读域加载失败：未安排视图呈现失败文案（数据源与周视图同一读域）。 */
  loadFailed: boolean;
  /** 点行编辑回调（页面级编辑卡开合态）。 */
  onRowEdit: (entry: CalendarDisplayItem) => void;
};

export default function AgendaSideCard({
  today,
  todayEntries,
  unscheduledEntries,
  loadFailed,
  onRowEdit,
}: AgendaSideCardProps) {
  const t = useTranslations("calendar");
  const [view, setView] = useState<"today" | "unscheduled">("today");

  return (
    <section
      className="flex flex-col gap-4 rounded-2xl border border-white/25 bg-aurora-ink/40 p-4 lg:min-h-0 lg:flex-1"
      data-testid="agenda-side-card"
    >
      <div
        className="flex h-9 items-center gap-1 rounded-lg bg-muted p-1 text-sm"
        role="group"
        aria-label={t("page.title")}
      >
        {(
          [
            ["today", t("agenda.today")],
            ["unscheduled", t("agenda.unscheduled")],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={view === value}
            onClick={() => setView(value)}
            className={`flex-1 rounded-md px-3 py-1 transition-colors ${
              view === value
                ? "bg-background font-medium shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {view === "today" ? (
        <TodayPanel today={today} entries={todayEntries} />
      ) : (
        <UnscheduledPanel
          entries={unscheduledEntries}
          loadFailed={loadFailed}
          onRowEdit={onRowEdit}
        />
      )}
    </section>
  );
}
