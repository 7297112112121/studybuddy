/**
 * 课表域写流程链:手动创建、PDF 上传、课程编辑与课程删除确认。校验提交门
 * 与统一接口复验共用 validation.ts 同一 zod schema;契约失败分支复用客户端
 * 失败分支策略(useApiFailureHandler)。既有普通日程写链(forms.ts)不触碰。
 */
import { useState, type ChangeEvent, type SubmitEvent } from "react";

import { useApiFailureHandler } from "@/share/api/contract";
import { toFieldErrors } from "@/config/error";
import { useCalendarStore } from "@/feature/calendar/presentation/store";
import {
  TIMETABLE_PDF_MAX_BYTES,
  isValidWeekStart,
  timetableCourseInputSchema,
  timetableCourseUpdateInputSchema,
  timeOfDateTime,
  type TimetableCourseFieldErrors,
  type TimetableCourseInput,
  type TimetableOccurrenceView,
  type TimetableWeekParity,
} from "@/feature/calendar/validation";

/** 空数值输入给对应字段提示,占位值仅用于让同一 schema 继续产出其余字段错误。 */
function parseNumericField(
  raw: string,
  placeholder: number,
  errorKey: string,
  errors: TimetableCourseFieldErrors,
  field: keyof TimetableCourseFieldErrors,
): number {
  if (raw.trim() === "") {
    errors[field] = errorKey;
    return placeholder;
  }
  return Number(raw);
}

/** 手动录入表单保存链:逐门课程规则字段态、字段错误即时消除与创建契约分支。 */
export function useTimetableManualForm(props: { onSaved?: () => void }) {
  const handleApiFailure = useApiFailureHandler();

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [weekday, setWeekday] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [startWeek, setStartWeek] = useState("");
  const [endWeek, setEndWeek] = useState("");
  const [weekParity, setWeekParity] = useState<TimetableWeekParity>("all");
  const [firstWeekMonday, setFirstWeekMonday] = useState("");
  const [fieldErrors, setFieldErrors] = useState<TimetableCourseFieldErrors>(
    {},
  );
  const [formError, setFormError] = useState(false);
  const [isPending, setIsPending] = useState(false);

  function clearFieldError(field: keyof TimetableCourseFieldErrors): void {
    setFieldErrors((prev) =>
      prev[field] === undefined ? prev : { ...prev, [field]: undefined },
    );
  }

  function onTitleChange(event: ChangeEvent<HTMLInputElement>): void {
    setTitle(event.target.value);
    clearFieldError("title");
  }
  function onContentChange(event: ChangeEvent<HTMLTextAreaElement>): void {
    setContent(event.target.value);
    clearFieldError("content");
  }
  function onWeekdayChange(event: ChangeEvent<HTMLSelectElement>): void {
    setWeekday(event.target.value);
    clearFieldError("weekday");
  }
  function onStartTimeChange(event: ChangeEvent<HTMLInputElement>): void {
    setStartTime(event.target.value);
    clearFieldError("startTime");
  }
  function onEndTimeChange(event: ChangeEvent<HTMLInputElement>): void {
    setEndTime(event.target.value);
    clearFieldError("endTime");
  }
  function onStartWeekChange(event: ChangeEvent<HTMLInputElement>): void {
    setStartWeek(event.target.value);
    clearFieldError("startWeek");
  }
  function onEndWeekChange(event: ChangeEvent<HTMLInputElement>): void {
    setEndWeek(event.target.value);
    clearFieldError("endWeek");
  }
  function onWeekParityChange(event: ChangeEvent<HTMLSelectElement>): void {
    setWeekParity(event.target.value as TimetableWeekParity);
    clearFieldError("weekParity");
  }
  function onFirstWeekMondayChange(event: ChangeEvent<HTMLInputElement>): void {
    setFirstWeekMonday(event.target.value);
    clearFieldError("firstWeekMonday");
  }

  async function handleSubmit(
    event: SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (isPending) return;

    const clientErrors: TimetableCourseFieldErrors = {};
    const payload: TimetableCourseInput = {
      title,
      content: content === "" ? null : content,
      weekday: parseNumericField(
        weekday,
        1,
        "calendar.error.weekdayInvalid",
        clientErrors,
        "weekday",
      ),
      startTime,
      endTime,
      startWeek: parseNumericField(
        startWeek,
        1,
        "calendar.error.weekOutOfRange",
        clientErrors,
        "startWeek",
      ),
      endWeek: parseNumericField(
        endWeek,
        1,
        "calendar.error.weekOutOfRange",
        clientErrors,
        "endWeek",
      ),
      weekParity,
      firstWeekMonday,
    };
    const parsed = timetableCourseInputSchema.safeParse(payload);
    const errors: TimetableCourseFieldErrors = {
      ...(parsed.success ? {} : toFieldErrors(parsed.error)),
      ...clientErrors,
    };
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError(false);
      return;
    }
    if (!parsed.success) return;

    setFieldErrors({});
    setFormError(false);
    setIsPending(true);
    const result = await useCalendarStore
      .getState()
      .createTimetableCourse(parsed.data);
    setIsPending(false);

    if (result.ok) {
      setTitle("");
      setContent("");
      setWeekday("");
      setStartTime("");
      setEndTime("");
      setStartWeek("");
      setEndWeek("");
      setWeekParity("all");
      setFirstWeekMonday("");
      props.onSaved?.();
      return;
    }
    await handleApiFailure(result, {
      onInvalidInput: (fieldErrors) =>
        setFieldErrors(fieldErrors as TimetableCourseFieldErrors),
      onFailure: () => setFormError(true),
    });
  }

  return {
    title,
    content,
    weekday,
    startTime,
    endTime,
    startWeek,
    endWeek,
    weekParity,
    firstWeekMonday,
    fieldErrors,
    formError,
    isPending,
    onTitleChange,
    onContentChange,
    onWeekdayChange,
    onStartTimeChange,
    onEndTimeChange,
    onStartWeekChange,
    onEndWeekChange,
    onWeekParityChange,
    onFirstWeekMondayChange,
    handleSubmit,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("dataUrl unavailable"));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(file);
  });
}

/** PDF 上传表单链:第 1 周周一与文件态、客户端文件校验与导入契约分支。 */
export function useTimetableUploadForm(props: { onSaved?: () => void }) {
  const handleApiFailure = useApiFailureHandler();

  const [firstWeekMonday, setFirstWeekMonday] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fieldErrors, setFieldErrors] = useState<TimetableCourseFieldErrors>(
    {},
  );
  const [formError, setFormError] = useState(false);
  const [isPending, setIsPending] = useState(false);

  function onFirstWeekMondayChange(event: ChangeEvent<HTMLInputElement>): void {
    setFirstWeekMonday(event.target.value);
    setFieldErrors((prev) =>
      prev.firstWeekMonday === undefined
        ? prev
        : { ...prev, firstWeekMonday: undefined },
    );
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const nextFile = event.target.files?.[0] ?? null;
    setFile(nextFile);
    setFormError(false);
    setFieldErrors((prev) => {
      if (prev.dataUrl === undefined) return prev;
      return { ...prev, dataUrl: undefined };
    });
  }

  async function handleSubmit(
    event: SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (isPending) return;

    const clientErrors: TimetableCourseFieldErrors = {};
    if (!isValidWeekStart(firstWeekMonday)) {
      clientErrors.firstWeekMonday = "calendar.error.invalidWeekStart";
    }
    if (file === null) {
      clientErrors.dataUrl = "calendar.error.pdfRequired";
    } else if (file.size > TIMETABLE_PDF_MAX_BYTES) {
      clientErrors.dataUrl = "calendar.error.pdfInvalid";
    }
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setFormError(false);
      return;
    }
    if (file === null) return;

    let dataUrl: string;
    try {
      dataUrl = await readFileAsDataUrl(file);
    } catch {
      setFieldErrors({ dataUrl: "calendar.error.pdfInvalid" });
      setFormError(false);
      return;
    }

    setFieldErrors({});
    setFormError(false);
    setIsPending(true);
    const result = await useCalendarStore
      .getState()
      .importTimetablePdf({ firstWeekMonday, dataUrl });
    setIsPending(false);

    if (result.ok) {
      setFile(null);
      props.onSaved?.();
      return;
    }
    await handleApiFailure(result, {
      onInvalidInput: (fieldErrors) =>
        setFieldErrors(fieldErrors as TimetableCourseFieldErrors),
      onFailure: () => setFormError(true),
    });
  }

  return {
    firstWeekMonday,
    fileName: file?.name ?? "",
    fieldErrors,
    formError,
    isPending,
    onFirstWeekMondayChange,
    onFileChange,
    handleSubmit,
  };
}

/** 课程编辑保存链:沿用事项/具体内容/时间范围字段,保存整门更新。 */
export function useTimetableCourseForm(props: {
  occurrence: TimetableOccurrenceView;
  onSaved?: () => void;
}) {
  const handleApiFailure = useApiFailureHandler();

  const [title, setTitle] = useState(props.occurrence.title);
  const [content, setContent] = useState(props.occurrence.content ?? "");
  const [startTime, setStartTime] = useState(
    props.occurrence.startTime
      ? timeOfDateTime(props.occurrence.startTime)
      : "",
  );
  const [endTime, setEndTime] = useState(
    props.occurrence.endTime ? timeOfDateTime(props.occurrence.endTime) : "",
  );
  const [fieldErrors, setFieldErrors] = useState<TimetableCourseFieldErrors>(
    {},
  );
  const [formError, setFormError] = useState(false);
  const [isPending, setIsPending] = useState(false);

  function clearFieldError(field: keyof TimetableCourseFieldErrors): void {
    setFieldErrors((prev) =>
      prev[field] === undefined ? prev : { ...prev, [field]: undefined },
    );
  }

  function onTitleChange(event: ChangeEvent<HTMLInputElement>): void {
    setTitle(event.target.value);
    clearFieldError("title");
  }
  function onContentChange(event: ChangeEvent<HTMLTextAreaElement>): void {
    setContent(event.target.value);
    clearFieldError("content");
  }
  function onStartTimeChange(event: ChangeEvent<HTMLInputElement>): void {
    setStartTime(event.target.value);
    clearFieldError("startTime");
  }
  function onEndTimeChange(event: ChangeEvent<HTMLInputElement>): void {
    setEndTime(event.target.value);
    clearFieldError("endTime");
  }

  async function handleSubmit(
    event: SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (isPending) return;

    const parsed = timetableCourseUpdateInputSchema.safeParse({
      title,
      content: content === "" ? null : content,
      startTime,
      endTime,
    });
    if (!parsed.success) {
      setFieldErrors(toFieldErrors(parsed.error));
      setFormError(false);
      return;
    }

    setFieldErrors({});
    setFormError(false);
    setIsPending(true);
    const result = await useCalendarStore
      .getState()
      .updateTimetableCourse(props.occurrence.courseId, parsed.data);
    setIsPending(false);

    if (result.ok) {
      props.onSaved?.();
      return;
    }
    await handleApiFailure(result, {
      onInvalidInput: (fieldErrors) =>
        setFieldErrors(fieldErrors as TimetableCourseFieldErrors),
      onNotFound: () => void useCalendarStore.getState().resync(),
      onFailure: () => setFormError(true),
    });
  }

  return {
    title,
    content,
    startTime,
    endTime,
    fieldErrors,
    formError,
    isPending,
    onTitleChange,
    onContentChange,
    onStartTimeChange,
    onEndTimeChange,
    handleSubmit,
  };
}

/** 课程删除确认链:确认层提示整门课程全部周次,删除契约分支。 */
export function useTimetableDeleteConfirm(onSettled?: () => void) {
  const handleApiFailure = useApiFailureHandler();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);

  function openConfirm(): void {
    setDeleteError(false);
    setConfirmOpen(true);
  }

  function closeConfirm(): void {
    setConfirmOpen(false);
  }

  async function confirmDelete(courseId: string): Promise<void> {
    setIsDeleting(true);
    const result = await useCalendarStore
      .getState()
      .deleteTimetableCourse(courseId);
    setIsDeleting(false);
    setConfirmOpen(false);

    if (result.ok) {
      onSettled?.();
      return;
    }
    await handleApiFailure(result, {
      onNotFound: async () => {
        await useCalendarStore.getState().resync();
        onSettled?.();
      },
      onFailure: () => setDeleteError(true),
    });
  }

  return {
    confirmOpen,
    openConfirm,
    closeConfirm,
    isDeleting,
    deleteError,
    confirmDelete,
  };
}
