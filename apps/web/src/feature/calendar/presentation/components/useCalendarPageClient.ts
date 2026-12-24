"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { useApiFailureHandler } from "@/share/api/contract";
import { localToday } from "@/util/date";
import type { ApiFailure } from "@/config/error";
import type { CalendarDisplayItem } from "@/feature/calendar/validation";
import { combineDateAndTime } from "@/feature/calendar/validation";
import { useCalendarStore } from "@/feature/calendar/presentation/store";
import { usePlanStore } from "@/feature/plan/presentation/store";

import { parseWeekParam, weekHref, type CalendarPageParams } from "../routes";
import { buildWeekDays, weekStartFor } from "../../domain/week";
import {
  selectTodaysSchedule,
  selectWeekUnscheduled,
} from "../../domain/selectors";
import { slotPrefillEnd, slotPrefillStart } from "../../domain/grid";
import type { WeekEntryDialogState } from "./WeekEntryDialog";

export function useCalendarPageClient({
  params,
}: {
  params: CalendarPageParams;
}) {
  const router = useRouter();
  const today = useToday();
  const entries = useCalendarStore((s) => s.entries);
  const todayEntries = useCalendarStore((s) => s.todayEntries);
  const loadError = useCalendarStore((s) => s.loadError);
  const handleApiFailure = useApiFailureHandler();

  // params 由薄壳 page 传入：同一次导航内引用稳定；跨导航由 page 侧新
  // searchParams 触发重建。
  const weekStart = parseWeekParam(params, today);

  // 读域契约失败分派:未授权(UNAUTHORIZED)跳登录由策略承接,
  // 技术失败已落读域失败态(loadError),此处无呈现动作
  const dispatchReadFailure = useCallback(
    async (result: ApiFailure): Promise<void> => {
      await handleApiFailure(result, { onFailure: () => {} });
    },
    [handleApiFailure],
  );

  // 导航域装载与失败重试共用同一链:load 返回新鲜契约结果(null 即过期丢弃)
  const retry = useCallback(async (): Promise<void> => {
    const data = await useCalendarStore.getState().load(weekStart);
    if (data !== null && !data.ok) {
      await dispatchReadFailure(data);
    }
  }, [weekStart, dispatchReadFailure]);

  // 数据经读/写编排装载双读域：导航域随定位变化，今日域锚定今天所在周
  useEffect(() => {
    void retry();
  }, [retry]);
  useEffect(() => {
    void useCalendarStore.getState().loadToday(weekStartFor(today));
  }, [today]);

  // 两卡按有无开始时间二分：今日卡只收已安排时间，无时间归右栏未安排卡（互斥，交集恒空）
  const todaysSchedule = useMemo(
    () => selectTodaysSchedule(todayEntries, today),
    [todayEntries, today],
  );
  const weekUnscheduled = useMemo(
    () => selectWeekUnscheduled(entries),
    [entries],
  );

  // 迷你月历点日 → 跳该日所在周（周一锚），周视图与迷你月历高亮随之联动
  const selectDate = (date: string) => {
    router.push(weekHref(date));
  };

  // 编辑卡开合：create 模式带日期与槽预填（双预填空串即不预填），edit 模式
  // 带原条目；周网格与标题按钮共用同一开合态。
  const [dialogState, setDialogState] = useState<WeekEntryDialogState | null>(
    null,
  );
  const openCreate = (date: string, slotMinutes: number) => {
    const prefillStart = combineDateAndTime(
      date,
      slotPrefillStart(slotMinutes),
    );
    const prefillEndTime = slotPrefillEnd(slotMinutes);
    setDialogState({
      mode: "create",
      date,
      prefillStart,
      prefillEnd:
        prefillEndTime === "" ? "" : combineDateAndTime(date, prefillEndTime),
    });
  };
  const days = buildWeekDays(weekStart, today);
  // 新建落点：今天在查看周落今天，否则落周一——新条目必落当前周，卡片立即可见
  const openCreateTitle = () => {
    setDialogState({
      mode: "create",
      date: days.some((day) => day.isToday) ? today : weekStart,
      prefillStart: "",
      prefillEnd: "",
    });
  };
  const openEdit = (entry: CalendarDisplayItem) => {
    setDialogState({ mode: "edit", entry });
  };
  const closeDialog = () => setDialogState(null);

  // 页内视图切换(薄瞬态):日历视图原样,计划视图由计划域组合层承担
  const [pageView, setPageView] = useState<"calendar" | "plan">("calendar");
  const planScope = usePlanStore((s) => s.scope);

  return {
    entries,
    todayEntries,
    loadError,
    retry,
    todaysSchedule,
    weekUnscheduled,
    selectDate,
    dialogState,
    openCreate,
    openCreateTitle,
    openEdit,
    closeDialog,
    days,
    weekStart,
    today,
    pageView,
    setPageView,
    planScope,
  };
}

/** 本地今天（"YYYY-MM-DD"）：mount 期定格一次，避免逐渲染漂移。 */
function useToday(): string {
  const [today] = useState(localToday);
  return today;
}
