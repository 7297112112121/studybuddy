"use client";

import { useState } from "react";

import type {
  DispatchActionType,
  DispatchScheduleSpec,
} from "@/feature/dispatch/validation";
import { DISPATCH_SCHEDULE_MODES } from "@/feature/dispatch/validation";

type DispatchDialogInput = {
  scheduleSpec: DispatchScheduleSpec;
  actionType: DispatchActionType;
  contentText: string;
  enabled: boolean;
};

type UseDispatchDialogOptions = {
  onCancel: () => void;
  onSubmit: (input: DispatchDialogInput) => void;
};

export function useDispatchDialog({
  onCancel,
  onSubmit,
}: UseDispatchDialogOptions) {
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

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      reset();
      onCancel();
    }
  };

  const handleSubmit = () => {
    onSubmit({
      scheduleSpec,
      actionType,
      contentText: contentText.trim(),
      enabled: true,
    });
  };

  return {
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
  };
}
