"use client";

/** 今日安排卡片内容:当天带时间的日程条目(只读)与空态/失败态。 */
import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { daySegments } from "@/feature/calendar/domain/datetime";
import { formatMonthDay } from "@/feature/calendar/domain/month";

import type { TodayScheduleCardProps } from "./contracts";

export default function TodayScheduleCard({
  status,
  today,
  entries,
  onRetry,
}: TodayScheduleCardProps) {
  const t = useTranslations("workbench");

  if (status === "loading") {
    return <p className="text-sm text-muted-foreground">{t("card.loading")}</p>;
  }

  if (status === "error") {
    return (
      <div role="alert" className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {t("error.cardLoadFailed")}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          {t("error.retry")}
        </Button>
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">
          {t("card.today_schedule.empty")}
        </p>
        <Link
          href="/calendar"
          className="text-sm font-medium text-primary hover:underline"
        >
          {t("card.today_schedule.go")}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-medium text-muted-foreground">
        {formatMonthDay(today)}
      </h3>
      <ul className="flex flex-col gap-2">
        {entries.map((entry) => {
          const timeLabel =
            daySegments(entry).find((segment) => segment.date === today)
              ?.label ?? "";
          return (
            <li
              key={entry.id}
              className="flex items-center gap-3 rounded-lg border border-border bg-background/40 px-3 py-2"
            >
              <span className="w-24 shrink-0 text-sm tabular-nums text-muted-foreground">
                {timeLabel}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {entry.title}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
