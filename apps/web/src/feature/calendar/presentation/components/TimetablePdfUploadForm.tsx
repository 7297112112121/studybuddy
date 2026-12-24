"use client";

/**
 * 课表 PDF 上传表单组合层(AXY-63):选择第 1 周周一与教务 PDF 课表文件,
 * 上传成功直接生成整学期课程日程;识别失败就地提示并可重选文件。
 * 字段态与上传链在 useTimetableUploadForm。
 */
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { useTimetableUploadForm } from "../actions/timetable-forms";
import EntryFieldRow from "./EntryFieldRow";

type TimetablePdfUploadFormProps = {
  onSaved?: () => void;
};

export default function TimetablePdfUploadForm({
  onSaved,
}: TimetablePdfUploadFormProps) {
  const t = useTranslations("calendar");
  const form = useTimetableUploadForm({ onSaved });

  return (
    <form
      onSubmit={form.handleSubmit}
      noValidate
      className="flex flex-col gap-3 border-t border-border pt-4"
    >
      <EntryFieldRow
        id="calendar-timetable-pdf-first-monday"
        label={t("timetable.firstWeekMondayLabel")}
        error={form.fieldErrors.firstWeekMonday}
      >
        <Input
          id="calendar-timetable-pdf-first-monday"
          type="date"
          value={form.firstWeekMonday}
          onChange={form.onFirstWeekMondayChange}
        />
      </EntryFieldRow>

      <EntryFieldRow
        id="calendar-timetable-pdf-file"
        label={t("timetable.pdfFileLabel")}
        error={form.fieldErrors.dataUrl}
      >
        <Input
          id="calendar-timetable-pdf-file"
          type="file"
          accept="application/pdf,.pdf"
          onChange={form.onFileChange}
        />
      </EntryFieldRow>

      {form.formError && (
        <p role="alert" className="text-destructive text-sm">
          {t("error.pdfUnrecognized")}
        </p>
      )}

      <Button type="submit" disabled={form.isPending}>
        {t("timetable.uploadButton")}
      </Button>
    </form>
  );
}
