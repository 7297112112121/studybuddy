"use client";

/**
 * 投送新建弹窗(AXY-32 骨架,闹钟式):定时形态选择(一次性/每天/每周几/
 * 每月几号 + 时刻)+ 动作二选 + 内容文本;提交经 onSubmit 上抛,弹窗开合
 * 受控,本件持表单局部态,不持业务状态与请求。
 */
import { useTranslations } from "next-intl";

import type {
  DispatchActionType,
  DispatchScheduleSpec,
} from "@/feature/dispatch/validation";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import DispatchActionFields from "./DispatchActionFields";
import DispatchScheduleFields from "./DispatchScheduleFields";
import { useDispatchDialog } from "./useDispatchDialog";

type DispatchDialogProps = {
  open: boolean;
  creating: boolean;
  createError: boolean;
  onSubmit: (input: {
    scheduleSpec: DispatchScheduleSpec;
    actionType: DispatchActionType;
    contentText: string;
    enabled: boolean;
  }) => void;
  onCancel: () => void;
};

export default function DispatchDialog(props: DispatchDialogProps) {
  const t = useTranslations("admin");
  const {
    mode,
    setMode,
    onceAt,
    setOnceAt,
    time,
    setTime,
    weekday,
    setWeekday,
    dayOfMonth,
    setDayOfMonth,
    actionType,
    setActionType,
    contentText,
    setContentText,
    specComplete,
    handleOpenChange,
    handleSubmit,
  } = useDispatchDialog({
    onCancel: props.onCancel,
    onSubmit: props.onSubmit,
  });

  return (
    <AlertDialog open={props.open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogTitle>{t("dispatch.createTitle")}</AlertDialogTitle>
        <AlertDialogDescription>
          {t("dispatch.createDescription")}
        </AlertDialogDescription>
        <div className="flex flex-col gap-3 py-2">
          <DispatchScheduleFields
            mode={mode}
            onceAt={onceAt}
            time={time}
            weekday={weekday}
            dayOfMonth={dayOfMonth}
            onModeChange={setMode}
            onOnceAtChange={setOnceAt}
            onTimeChange={setTime}
            onWeekdayChange={setWeekday}
            onDayOfMonthChange={setDayOfMonth}
          />
          <DispatchActionFields
            actionType={actionType}
            contentText={contentText}
            onActionTypeChange={setActionType}
            onContentTextChange={setContentText}
          />
          {props.createError && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <span aria-hidden>⚠</span>
              <span>{t("dispatch.failed")}</span>
            </div>
          )}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("panel.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={
              props.creating || contentText.trim().length === 0 || !specComplete
            }
            onClick={handleSubmit}
          >
            {t("dispatch.submit")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
