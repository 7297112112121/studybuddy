"use client";

import type { ChangeEvent } from "react";
import { useTranslations } from "next-intl";

import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

import EntryFieldRow from "./EntryFieldRow";

type EntryTimeRangeFieldsProps = {
  timeRangeEnabled: boolean;
  startTime: string;
  endTime: string;
  startTimeError?: string;
  endTimeError?: string;
  onTimeRangeChange: (checked: boolean) => void;
  onStartTimeChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onEndTimeChange: (event: ChangeEvent<HTMLInputElement>) => void;
};

export default function EntryTimeRangeFields({
  timeRangeEnabled,
  startTime,
  endTime,
  startTimeError,
  endTimeError,
  onTimeRangeChange,
  onStartTimeChange,
  onEndTimeChange,
}: EntryTimeRangeFieldsProps) {
  const t = useTranslations("calendar");

  return (
    <>
      {/* 启用时间范围:关闭=无时间条目,起止输入禁用 */}
      <div className="flex items-center justify-between">
        <span className="text-sm">{t("form.timeRangeToggle")}</span>
        <Switch
          aria-label={t("form.timeRangeToggle")}
          checked={timeRangeEnabled}
          onCheckedChange={onTimeRangeChange}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <EntryFieldRow
          id="calendar-entry-start"
          label={t("form.startTimeLabel")}
          error={startTimeError}
        >
          <Input
            id="calendar-entry-start"
            type="datetime-local"
            step={60}
            value={startTime}
            disabled={!timeRangeEnabled}
            onChange={onStartTimeChange}
          />
        </EntryFieldRow>
        <EntryFieldRow
          id="calendar-entry-end"
          label={t("form.endTimeLabel")}
          error={endTimeError}
        >
          <Input
            id="calendar-entry-end"
            type="datetime-local"
            step={60}
            value={endTime}
            disabled={!timeRangeEnabled || startTime === ""}
            onChange={onEndTimeChange}
          />
        </EntryFieldRow>
      </div>
    </>
  );
}
