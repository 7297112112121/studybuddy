"use client";

/**
 * 日历页组合层：订阅日历 store 双读域（导航域随 URL 周锚装载、今日域锚定
 * 今天所在周，失败态与重试接线周视图），接路由词汇与日期工具派生导航链接
 * 与读域过滤；编辑卡开合（薄瞬态）内联本层。断点依内容：周网格 min-w-720
 * 自带横滚兜底，lg 起双栏（周卡窄段内横滚，2xl 起免横滚），以下纵向堆叠。
 */
import { PlanView } from "@/feature/plan/presentation/components/PlanView";

import type { CalendarPageParams } from "../routes";
import AgendaSideCard from "./AgendaSideCard";
import CalendarPageHeader from "./CalendarPageHeader";
import MiniMonthCard from "./MiniMonthCard";
import { useCalendarPageClient } from "./useCalendarPageClient";
import WeekEntryDialog from "./WeekEntryDialog";
import WeekView from "./WeekView";

export default function CalendarPageClient({
  params,
}: {
  params: CalendarPageParams;
}) {
  const {
    entries,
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
  } = useCalendarPageClient({ params });

  return (
    <main
      className={`relative isolate flex w-full flex-col gap-6 p-4 text-foreground md:p-6 ${
        pageView === "plan"
          ? "h-[calc(100dvh-4rem)] min-h-0 overflow-hidden"
          : ""
      }`}
    >
      <CalendarPageHeader
        pageView={pageView}
        onViewChange={setPageView}
        onCreate={openCreateTitle}
      />
      {pageView === "plan" ? (
        <PlanView
          planId={planScope}
          onNewEntry={() => setPageView("calendar")}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <WeekView
              days={days}
              entries={entries}
              loadFailed={loadError}
              onRetry={() => void retry()}
              onCreate={openCreate}
              onEdit={openEdit}
            />
          </div>
          <div className="flex flex-col gap-6">
            {/* key 绑 URL 周所在月：跨月翻周/点日跳周重挂载回落所在月，
                同月内翻周不重挂载、手动翻月态保留 */}
            <MiniMonthCard
              key={weekStart.slice(0, 7)}
              weekStart={weekStart}
              today={today}
              weekDates={days.map((day) => day.date)}
              onSelect={selectDate}
            />
            <AgendaSideCard
              today={today}
              todayEntries={todaysSchedule}
              unscheduledEntries={weekUnscheduled}
              loadFailed={loadError}
              onRowEdit={openEdit}
            />
          </div>
        </div>
      )}
      <WeekEntryDialog state={dialogState} onClose={closeDialog} />
    </main>
  );
}
