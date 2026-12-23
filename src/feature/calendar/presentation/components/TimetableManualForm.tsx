"use client";

/**
 * 课表手动录入表单组合层(AXY-63):逐门填写课程规则(课程名、地点/老师、
 * 上课日、起止时刻、起止周、单双周、第 1 周周一);字段态与保存链在
 * useTimetableManualForm。
 */
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import { useTimetableManualForm } from "../actions/timetable-forms";
import EntryFieldRow from "./EntryFieldRow";

const WEEKDAY_KEYS = [
  "weekdayMon",
  "weekdayTue",
  "weekdayWed",
  "weekdayThu",
  "weekdayFri",
  "weekdaySat",
  "weekdaySun",
] as const;

type TimetableManualFormProps = {
  onSaved?: () => void;
};

export default function TimetableManualForm({
  onSaved,
}: TimetableManualFormProps) {
  const t = useTranslations("calendar");
  const form = useTimetableManualForm({ onSaved });

  return (
    <form
      onSubmit={form.handleSubmit}
      noValidate
      className="flex flex-col gap-3 border-t border-border pt-4"
    >
      <EntryFieldRow
        id="calendar-timetable-title"
        label={t("timetable.courseTitleLabel")}
        error={form.fieldErrors.title}
      >
        <Input
          id="calendar-timetable-title"
          value={form.title}
          maxLength={50}
          onChange={form.onTitleChange}
        />
      </EntryFieldRow>

      <EntryFieldRow
        id="calendar-timetable-content"
        label={t("timetable.courseContentLabel")}
        error={form.fieldErrors.content}
      >
        <Textarea
          id="calendar-timetable-content"
          value={form.content}
          maxLength={2000}
          onChange={form.onContentChange}
        />
      </EntryFieldRow>

      <EntryFieldRow
        id="calendar-timetable-weekday"
        label={t("timetable.weekdayLabel")}
        error={form.fieldErrors.weekday}
      >
        <select
          id="calendar-timetable-weekday"
          value={form.weekday}
          onChange={form.onWeekdayChange}
          className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-base md:text-sm"
        >
          <option value="">--</option>
          {WEEKDAY_KEYS.map((key, index) => (
            <option key={key} value={String(index + 1)}>
              {t(`timetable.${key}`)}
            </option>
          ))}
        </select>
      </EntryFieldRow>

      <div className="grid grid-cols-2 gap-3">
        <EntryFieldRow
          id="calendar-timetable-start-time"
          label={t("form.startTimeLabel")}
          error={form.fieldErrors.startTime}
        >
          <Input
            id="calendar-timetable-start-time"
            type="time"
            value={form.startTime}
            onChange={form.onStartTimeChange}
          />
        </EntryFieldRow>
        <EntryFieldRow
          id="calendar-timetable-end-time"
          label={t("form.endTimeLabel")}
          error={form.fieldErrors.endTime}
        >
          <Input
            id="calendar-timetable-end-time"
            type="time"
            value={form.endTime}
            onChange={form.onEndTimeChange}
          />
        </EntryFieldRow>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <EntryFieldRow
          id="calendar-timetable-start-week"
          label={t("timetable.startWeekLabel")}
          error={form.fieldErrors.startWeek}
        >
          <Input
            id="calendar-timetable-start-week"
            type="number"
            min={1}
            max={30}
            value={form.startWeek}
            onChange={form.onStartWeekChange}
          />
        </EntryFieldRow>
        <EntryFieldRow
          id="calendar-timetable-end-week"
          label={t("timetable.endWeekLabel")}
          error={form.fieldErrors.endWeek}
        >
          <Input
            id="calendar-timetable-end-week"
            type="number"
            min={1}
            max={30}
            value={form.endWeek}
            onChange={form.onEndWeekChange}
          />
        </EntryFieldRow>
      </div>

      <EntryFieldRow
        id="calendar-timetable-week-parity"
        label={t("timetable.weekParityLabel")}
        error={form.fieldErrors.weekParity}
      >
        <select
          id="calendar-timetable-week-parity"
          value={form.weekParity}
          onChange={form.onWeekParityChange}
          className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-base md:text-sm"
        >
          <option value="all">{t("timetable.parityAll")}</option>
          <option value="odd">{t("timetable.parityOdd")}</option>
          <option value="even">{t("timetable.parityEven")}</option>
        </select>
      </EntryFieldRow>

      <EntryFieldRow
        id="calendar-timetable-manual-first-monday"
        label={t("timetable.firstWeekMondayLabel")}
        error={form.fieldErrors.firstWeekMonday}
      >
        <Input
          id="calendar-timetable-manual-first-monday"
          type="date"
          value={form.firstWeekMonday}
          onChange={form.onFirstWeekMondayChange}
        />
      </EntryFieldRow>

      {form.formError && (
        <p role="alert" className="text-destructive text-sm">
          {t("error.saveFailed")}
        </p>
      )}

      <Button type="submit" disabled={form.isPending}>
        {t("timetable.addButton")}
      </Button>
    </form>
  );
}
