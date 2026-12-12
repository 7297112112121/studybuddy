"use client";

/**
 * 今日日程（纯展示）：渲染今天当天已安排时间的条目列表（过滤派生在页面
 * 组合层，selectTodaysSchedule）；标题日期为纯函数排版派生；行内仅删除，
 * 编辑入口仅周视图色块，删除确认由 EntryRow 内置状态机承接。
 */
import { useTranslations } from "next-intl";

import type { CalendarEntryView } from "@/feature/calendar/validation";

import { formatMonthDay } from "../../domain/month";
import EntryRow from "./EntryRow";

type TodayPanelProps = {
  today: string;
  /** 今天当天已安排时间的条目（页面组合层 selectTodaysSchedule 派生产物）。 */
  entries: CalendarEntryView[];
};

export default function TodayPanel({ today, entries }: TodayPanelProps) {
  const t = useTranslations("calendar");

  return (
    <section
      className="flex flex-col gap-4 rounded-2xl border border-white/25 bg-aurora-ink/40 p-4"
      data-testid="today-panel"
    >
      <h2 className="text-base font-semibold tracking-tight">
        {formatMonthDay(today)} · 今天
      </h2>
      {entries.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("empty.day")}</p>
      ) : (
        <ul className="flex flex-col">
          {entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
    </section>
  );
}
