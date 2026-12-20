"use client";

import { useTranslations } from "next-intl";

import { DISPATCH_SCHEDULE_MODES } from "@/feature/dispatch/validation";

type DispatchScheduleMode = (typeof DISPATCH_SCHEDULE_MODES)[number];

type DispatchScheduleFieldsProps = {
  mode: DispatchScheduleMode;
  onceAt: string;
  time: string;
  weekday: number;
  dayOfMonth: number;
  onModeChange: (mode: DispatchScheduleMode) => void;
  onOnceAtChange: (value: string) => void;
  onTimeChange: (value: string) => void;
  onWeekdayChange: (value: number) => void;
  onDayOfMonthChange: (value: number) => void;
};

export default function DispatchScheduleFields({
  mode,
  onceAt,
  time,
  weekday,
  dayOfMonth,
  onModeChange,
  onOnceAtChange,
  onTimeChange,
  onWeekdayChange,
  onDayOfMonthChange,
}: DispatchScheduleFieldsProps) {
  const t = useTranslations("admin");

  return (
    <>
      <div className="flex flex-col gap-1">
        <label
          className="text-xs text-muted-foreground"
          htmlFor="dispatch-mode"
        >
          {t("dispatch.modeLabel")}
        </label>
        <select
          id="dispatch-mode"
          value={mode}
          onChange={(event) =>
            onModeChange(event.target.value as DispatchScheduleMode)
          }
          className="h-9 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
        >
          {DISPATCH_SCHEDULE_MODES.map((value) => (
            <option key={value} value={value}>
              {t(`dispatch.mode.${value}`)}
            </option>
          ))}
        </select>
      </div>
      {mode === "once" ? (
        <div className="flex flex-col gap-1">
          <label
            className="text-xs text-muted-foreground"
            htmlFor="dispatch-once-at"
          >
            {t("dispatch.onceAtLabel")}
          </label>
          <input
            id="dispatch-once-at"
            type="datetime-local"
            value={onceAt}
            onChange={(event) => onOnceAtChange(event.target.value)}
            className="h-9 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <label
            className="text-xs text-muted-foreground"
            htmlFor="dispatch-time"
          >
            {t("dispatch.timeLabel")}
          </label>
          <input
            id="dispatch-time"
            type="time"
            value={time}
            onChange={(event) => onTimeChange(event.target.value)}
            className="h-9 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      )}
      {mode === "weekly" && (
        <div className="flex flex-col gap-1">
          <label
            className="text-xs text-muted-foreground"
            htmlFor="dispatch-weekday"
          >
            {t("dispatch.weekdayLabel")}
          </label>
          <select
            id="dispatch-weekday"
            value={weekday}
            onChange={(event) => onWeekdayChange(Number(event.target.value))}
            className="h-9 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
          >
            {Array.from({ length: 7 }, (_, index) => (
              <option key={index} value={index}>
                {t(`dispatch.weekday.${index}`)}
              </option>
            ))}
          </select>
        </div>
      )}
      {mode === "monthly" && (
        <div className="flex flex-col gap-1">
          <label
            className="text-xs text-muted-foreground"
            htmlFor="dispatch-day"
          >
            {t("dispatch.dayLabel")}
          </label>
          <input
            id="dispatch-day"
            type="number"
            min={1}
            max={31}
            value={dayOfMonth}
            onChange={(event) => onDayOfMonthChange(Number(event.target.value))}
            className="h-9 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      )}
    </>
  );
}
