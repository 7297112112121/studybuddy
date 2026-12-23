/**
 * 课表域写流程链(design 步骤 3 空壳):手动创建、PDF 上传、课程编辑与课程
 * 删除确认。校验提交门与统一接口复验共用 validation.ts 同一 zod schema;
 * 契约失败分支复用客户端失败分支策略(useApiFailureHandler)。
 * 既有普通日程写链(forms.ts)不触碰。
 */
import type { ChangeEvent, SubmitEvent } from "react";

import type {
  TimetableCourseFieldErrors,
  TimetableOccurrenceView,
  TimetableWeekParity,
} from "@/feature/calendar/validation";
import { timeOfDateTime } from "@/feature/calendar/validation";

export function useTimetableManualForm(_props: { onSaved?: () => void }) {
  return {
    title: "",
    content: "",
    weekday: "",
    startTime: "",
    endTime: "",
    startWeek: "",
    endWeek: "",
    weekParity: "all" as TimetableWeekParity,
    firstWeekMonday: "",
    fieldErrors: {} as TimetableCourseFieldErrors,
    formError: false,
    isPending: false,
    onTitleChange: (_event: ChangeEvent<HTMLInputElement>): void => {},
    onContentChange: (_event: ChangeEvent<HTMLTextAreaElement>): void => {},
    onWeekdayChange: (_event: ChangeEvent<HTMLSelectElement>): void => {},
    onStartTimeChange: (_event: ChangeEvent<HTMLInputElement>): void => {},
    onEndTimeChange: (_event: ChangeEvent<HTMLInputElement>): void => {},
    onStartWeekChange: (_event: ChangeEvent<HTMLInputElement>): void => {},
    onEndWeekChange: (_event: ChangeEvent<HTMLInputElement>): void => {},
    onWeekParityChange: (_event: ChangeEvent<HTMLSelectElement>): void => {},
    onFirstWeekMondayChange: (
      _event: ChangeEvent<HTMLInputElement>,
    ): void => {},
    handleSubmit: (_event: SubmitEvent<HTMLFormElement>): void => {},
  };
}

export function useTimetableUploadForm(_props: { onSaved?: () => void }) {
  return {
    firstWeekMonday: "",
    fileName: "",
    fieldErrors: {} as TimetableCourseFieldErrors,
    formError: false,
    isPending: false,
    onFirstWeekMondayChange: (
      _event: ChangeEvent<HTMLInputElement>,
    ): void => {},
    onFileChange: (_event: ChangeEvent<HTMLInputElement>): void => {},
    handleSubmit: (_event: SubmitEvent<HTMLFormElement>): void => {},
  };
}

export function useTimetableCourseForm(props: {
  occurrence: TimetableOccurrenceView;
  onSaved?: () => void;
}) {
  return {
    title: props.occurrence.title,
    content: props.occurrence.content ?? "",
    startTime: props.occurrence.startTime
      ? timeOfDateTime(props.occurrence.startTime)
      : "",
    endTime: props.occurrence.endTime
      ? timeOfDateTime(props.occurrence.endTime)
      : "",
    fieldErrors: {} as TimetableCourseFieldErrors,
    formError: false,
    isPending: false,
    onTitleChange: (_event: ChangeEvent<HTMLInputElement>): void => {},
    onContentChange: (_event: ChangeEvent<HTMLTextAreaElement>): void => {},
    onStartTimeChange: (_event: ChangeEvent<HTMLInputElement>): void => {},
    onEndTimeChange: (_event: ChangeEvent<HTMLInputElement>): void => {},
    handleSubmit: (_event: SubmitEvent<HTMLFormElement>): void => {},
  };
}

export function useTimetableDeleteConfirm(_onSettled?: () => void) {
  return {
    confirmOpen: false,
    openConfirm: (): void => {},
    closeConfirm: (): void => {},
    isDeleting: false,
    deleteError: false,
    confirmDelete: async (_courseId: string): Promise<void> => {},
  };
}
