"use client";

/**
 * 周视图编辑卡组合层：Dialog 承载表单（EntryForm 双挂载点之一）——create
 * 模式顶部「普通日程 / 课表」分类栏（默认普通日程，表单与原有一致）；
 * 课表分类挂载 TimetableCreateForm（上传 PDF 课表 / 手动输入）。edit 模式区分
 * 普通条目（EntryForm）与课程日程（TimetableCourseEditForm 整门更新）；删除
 * 确认链按类型分派，课程删除提示全部周次。
 */
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import type {
  CalendarDisplayItem,
  TimetableOccurrenceView,
} from "@/feature/calendar/validation";

import { useEntryDeleteConfirm } from "../actions/forms";
import { useTimetableDeleteConfirm as useCourseDeleteConfirm } from "../actions/timetable-forms";
import EntryDeleteConfirm from "./EntryDeleteConfirm";
import EntryForm from "./EntryForm";
import TimetableCourseEditForm from "./TimetableCourseEditForm";
import TimetableCreateForm from "./TimetableCreateForm";

/** 编辑卡开合态：create 模式带日期，双预填空串即不预填（右栏未安排卡新建），edit 模式带原条目（普通条目或课程日程）。 */
export type WeekEntryDialogState =
  | {
      mode: "create";
      date: string;
      prefillStart: string;
      prefillEnd: string;
    }
  | { mode: "edit"; entry: CalendarDisplayItem };

export type WeekEntryDialogProps = {
  state: WeekEntryDialogState | null;
  onClose: () => void;
};

export default function WeekEntryDialog({
  state,
  onClose,
}: WeekEntryDialogProps) {
  const t = useTranslations("calendar");
  const {
    confirmOpen,
    openConfirm,
    closeConfirm,
    isDeleting,
    deleteError,
    confirmDelete,
  } = useEntryDeleteConfirm(onClose);
  const courseDelete = useCourseDeleteConfirm(onClose);

  if (state === null) {
    return null;
  }

  const editing = state.mode === "edit";
  const courseOccurrence =
    state.mode === "edit" && state.entry.courseId !== undefined
      ? (state.entry as TimetableOccurrenceView)
      : null;

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? courseOccurrence !== null
                  ? t("week.dialogCourseEdit")
                  : t("week.dialogEdit")
                : t("week.dialogCreate")}
            </DialogTitle>
          </DialogHeader>
          {editing ? (
            courseOccurrence !== null ? (
              <TimetableCourseEditForm
                occurrence={courseOccurrence}
                onSaved={onClose}
              />
            ) : (
              <EntryForm
                date={state.entry.date}
                entry={state.entry}
                showDateField={false}
                onSaved={onClose}
              />
            )
          ) : (
            <Tabs defaultValue="normal" className="gap-3">
              <TabsList className="w-full">
                <TabsTrigger value="normal">
                  {t("timetable.categoryNormal")}
                </TabsTrigger>
                <TabsTrigger value="timetable">
                  {t("timetable.categoryTimetable")}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="normal">
                <EntryForm
                  date={state.date}
                  showDateField={false}
                  initialStartTime={state.prefillStart}
                  initialEndTime={state.prefillEnd}
                  onSaved={onClose}
                />
              </TabsContent>
              <TabsContent value="timetable">
                <TimetableCreateForm onSaved={onClose} />
              </TabsContent>
            </Tabs>
          )}
          {editing && (
            <div className="flex flex-col items-end gap-1">
              <Button
                variant="ghost"
                className="text-destructive"
                onClick={
                  courseOccurrence !== null
                    ? courseDelete.openConfirm
                    : openConfirm
                }
              >
                {t("entry.delete")}
              </Button>
              {/* 删除失败时弹窗保持在场承载文案，落定回调不触发 */}
              {(deleteError || courseDelete.deleteError) && (
                <p role="alert" className="text-destructive text-sm">
                  {t("error.deleteFailed")}
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
      {state.mode === "edit" && courseOccurrence === null && (
        <EntryDeleteConfirm
          open={confirmOpen}
          title={state.entry.title}
          isPending={isDeleting}
          onCancel={closeConfirm}
          onConfirm={() => confirmDelete(state.entry.id)}
        />
      )}
      {state.mode === "edit" && courseOccurrence !== null && (
        <EntryDeleteConfirm
          open={courseDelete.confirmOpen}
          title={state.entry.title}
          hint={t("entry.confirmCourseDeleteHint")}
          isPending={courseDelete.isDeleting}
          onCancel={courseDelete.closeConfirm}
          onConfirm={() =>
            void courseDelete.confirmDelete(courseOccurrence.courseId)
          }
        />
      )}
    </>
  );
}
