"use client";

/**
 * 投送新建弹窗(AXY-32 骨架,闹钟式):定时形态选择(一次性/每天/每周几/
 * 每月几号 + 时刻)+ 动作二选 + 内容文本;提交经 onSubmit 上抛,弹窗开合
 * 受控,本件持表单局部态,不持业务状态与请求。
 */
import { useState } from "react";
import { useTranslations } from "next-intl";

import type {
  DispatchActionType,
  DispatchScheduleSpec,
} from "@/feature/dispatch/validation";
import {
  DISPATCH_ACTION_TYPES,
  DISPATCH_SCHEDULE_MODES,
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
  const [mode, setMode] =
    useState<(typeof DISPATCH_SCHEDULE_MODES)[number]>("daily");
  const [onceAt, setOnceAt] = useState("");
  const [time, setTime] = useState("08:00");
  const [weekday, setWeekday] = useState(1);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [actionType, setActionType] = useState<DispatchActionType>("greet");
  const [contentText, setContentText] = useState("");

  const reset = () => {
    setMode("daily");
    setOnceAt("");
    setTime("08:00");
    setWeekday(1);
    setDayOfMonth(1);
    setActionType("greet");
    setContentText("");
  };

  const scheduleSpec: DispatchScheduleSpec =
    mode === "once"
      ? { mode, onceAt: onceAt === "" ? undefined : onceAt }
      : mode === "daily"
        ? { mode, time }
        : mode === "weekly"
          ? { mode, time, weekday }
          : { mode, time, dayOfMonth };

  const specComplete =
    mode === "once"
      ? onceAt !== ""
      : mode === "daily"
        ? time !== ""
        : mode === "weekly"
          ? time !== ""
          : dayOfMonth >= 1 && dayOfMonth <= 31;

  return (
    <AlertDialog
      open={props.open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          reset();
          props.onCancel();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>{t("dispatch.createTitle")}</AlertDialogTitle>
        <AlertDialogDescription>
          {t("dispatch.createDescription")}
        </AlertDialogDescription>
        <div className="flex flex-col gap-3 py-2">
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
                setMode(
                  event.target
                    .value as (typeof DISPATCH_SCHEDULE_MODES)[number],
                )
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
                onChange={(event) => setOnceAt(event.target.value)}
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
                onChange={(event) => setTime(event.target.value)}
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
                onChange={(event) => setWeekday(Number(event.target.value))}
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
                onChange={(event) => setDayOfMonth(Number(event.target.value))}
                className="h-9 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          )}
          <div className="flex flex-col gap-1">
            <label
              className="text-xs text-muted-foreground"
              htmlFor="dispatch-action"
            >
              {t("dispatch.actionLabel")}
            </label>
            <select
              id="dispatch-action"
              value={actionType}
              onChange={(event) =>
                setActionType(event.target.value as DispatchActionType)
              }
              className="h-9 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
            >
              {DISPATCH_ACTION_TYPES.map((value) => (
                <option key={value} value={value}>
                  {t(`dispatch.action.${value}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label
              className="text-xs text-muted-foreground"
              htmlFor="dispatch-content"
            >
              {t("dispatch.contentLabel")}
            </label>
            <textarea
              id="dispatch-content"
              rows={3}
              maxLength={2000}
              value={contentText}
              onChange={(event) => setContentText(event.target.value)}
              placeholder={t("dispatch.contentPlaceholder")}
              className="resize-y rounded-lg border border-input bg-muted/60 p-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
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
            onClick={() =>
              props.onSubmit({
                scheduleSpec,
                actionType,
                contentText: contentText.trim(),
                enabled: true,
              })
            }
          >
            {t("dispatch.submit")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
