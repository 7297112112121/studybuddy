"use client";

/**
 * 未安排时间内容体（纯展示）：渲染当前查看周的无时间条目列表（过滤派生
 * 在页面组合层，selectWeekUnscheduled），行首展示周几；读域
 * 失败时呈现失败文案（重试入口收敛在周视图主区）；卡壳与标题由
 * AgendaSideCard 承接；无时间条目点行进编辑
 * （页面级编辑卡回调），行内仅删除，删除确认由 EntryRow 内置状态机承接。
 */
import { useTranslations } from "next-intl";

import type { CalendarDisplayItem } from "@/feature/calendar/validation";

import { weekdayKeyOf } from "../../domain/week";
import EntryRow from "./EntryRow";

type UnscheduledPanelProps = {
  /** 当前查看周的无时间条目（页面组合层 selectWeekUnscheduled 派生产物）。 */
  entries: CalendarDisplayItem[];
  /** 导航读域加载失败：失败文案替代空态（数据源与周视图同一读域）。 */
  loadFailed: boolean;
  /** 点行编辑回调（页面级编辑卡开合态）。 */
  onRowEdit: (entry: CalendarDisplayItem) => void;
};

export default function UnscheduledPanel({
  entries,
  loadFailed,
  onRowEdit,
}: UnscheduledPanelProps) {
  const t = useTranslations("calendar");

  return (
    <div className="flex flex-col gap-4" data-testid="unscheduled-panel">
      {loadFailed ? (
        <p role="alert" className="text-muted-foreground text-sm">
          {t("week.loadFailed")}
        </p>
      ) : entries.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {t("unscheduled.empty")}
        </p>
      ) : (
        <ul className="flex flex-col">
          {entries.map((entry) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              leadingText={t(`weekday.${weekdayKeyOf(entry.date)}`)}
              onRowEdit={() => onRowEdit(entry)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
