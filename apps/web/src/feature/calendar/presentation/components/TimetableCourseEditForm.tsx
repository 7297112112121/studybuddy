"use client";

/**
 * 课程日程编辑表单组合层(AXY-63):沿用既有字段(事项、具体内容、时间范围),
 * 周几/周次/单双周不可改;保存整门更新,作用于该课程全部周次。
 */
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import type { TimetableOccurrenceView } from "@/feature/calendar/validation";

import { useTimetableCourseForm } from "../actions/timetable-forms";
import EntryFieldRow from "./EntryFieldRow";

type TimetableCourseEditFormProps = {
  occurrence: TimetableOccurrenceView;
  onSaved?: () => void;
};

export default function TimetableCourseEditForm({
  occurrence,
  onSaved,
}: TimetableCourseEditFormProps) {
  const t = useTranslations("calendar");
  const form = useTimetableCourseForm({ occurrence, onSaved });

  return (
    <form
      onSubmit={form.handleSubmit}
      noValidate
      className="flex flex-col gap-3 border-t border-border pt-4"
    >
      <EntryFieldRow
        id="calendar-course-title"
        label={t("form.titleLabel")}
        error={form.fieldErrors.title}
      >
        <Input
          id="calendar-course-title"
          value={form.title}
          maxLength={50}
          onChange={form.onTitleChange}
        />
      </EntryFieldRow>

      <EntryFieldRow
        id="calendar-course-content"
        label={t("form.contentLabel")}
        error={form.fieldErrors.content}
      >
        <Textarea
          id="calendar-course-content"
          value={form.content}
          maxLength={2000}
          onChange={form.onContentChange}
        />
      </EntryFieldRow>

      <div className="grid grid-cols-2 gap-3">
        <EntryFieldRow
          id="calendar-course-start-time"
          label={t("form.startTimeLabel")}
          error={form.fieldErrors.startTime}
        >
          <Input
            id="calendar-course-start-time"
            type="time"
            value={form.startTime}
            onChange={form.onStartTimeChange}
          />
        </EntryFieldRow>
        <EntryFieldRow
          id="calendar-course-end-time"
          label={t("form.endTimeLabel")}
          error={form.fieldErrors.endTime}
        >
          <Input
            id="calendar-course-end-time"
            type="time"
            value={form.endTime}
            onChange={form.onEndTimeChange}
          />
        </EntryFieldRow>
      </div>

      {form.formError && (
        <p role="alert" className="text-destructive text-sm">
          {t("error.saveFailed")}
        </p>
      )}

      <Button type="submit" disabled={form.isPending}>
        {t("form.saveButton")}
      </Button>
    </form>
  );
}
