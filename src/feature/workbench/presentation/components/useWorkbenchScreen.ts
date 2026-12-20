"use client";

/**
 * 工作台屏模块根状态机 hook:挂载装载布局、按布局触发三卡独立读取、
 * 派生今日条目与派生回调;组件只消费本 hook 返回值。
 */
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

import { selectTodaysSchedule } from "@/feature/calendar/domain/selectors";
import { weekStartFor } from "@/feature/calendar/domain/week";
import { useWorkbenchStore } from "@/feature/workbench/presentation/store";
import {
  WORKBENCH_CARD_TYPES,
  type WorkbenchCardType,
} from "@/feature/workbench/validation";
import { localToday } from "@/util/date";

export function useWorkbenchScreen() {
  const t = useTranslations("workbench");
  const cards = useWorkbenchStore((state) => state.cards);
  const layoutError = useWorkbenchStore((state) => state.layoutError);
  const saveError = useWorkbenchStore((state) => state.saveError);
  const todaySlice = useWorkbenchStore((state) => state.today);
  const recentClassroom = useWorkbenchStore((state) => state.recentClassroom);
  const classroomCode = useWorkbenchStore((state) => state.classroomCode);
  const recommendedPractice = useWorkbenchStore(
    (state) => state.recommendedPractice,
  );
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    void useWorkbenchStore.getState().hydrateLayout();
  }, []);

  // 每次布局就绪/变更(含从课堂返回后重挂载)按当前布局触发对应卡片读取。
  useEffect(() => {
    if (cards === null) return;
    const store = useWorkbenchStore.getState();
    if (cards.includes("today_schedule")) {
      void store.loadTodayCard(weekStartFor(localToday()));
    }
    if (cards.includes("recent_classroom")) {
      void store.loadRecentClassroom();
    }
    if (cards.includes("classroom_code")) {
      void store.loadClassroomCodeCard();
    }
    if (cards.includes("recommended_practice")) {
      void store.loadRecommendedPractice();
    }
  }, [cards]);

  const today = localToday();
  const todayEntries = useMemo(
    () => selectTodaysSchedule(todaySlice.entries, today),
    [todaySlice.entries, today],
  );
  const addableCards = useMemo(() => {
    const existing = cards ?? [];
    return WORKBENCH_CARD_TYPES.filter((type) => !existing.includes(type)).map(
      (type) => ({
        type,
        title: t(`card.${type}.title`),
        description: t(`addDialog.descriptions.${type}`),
      }),
    );
  }, [cards, t]);

  const cardTitle = (type: WorkbenchCardType) => t(`card.${type}.title`);
  const openAdd = () => setAddOpen(true);
  const addCard = (type: WorkbenchCardType) => {
    setAddOpen(false);
    void useWorkbenchStore.getState().addCard(type);
  };
  const removeCard = (type: WorkbenchCardType) => {
    void useWorkbenchStore.getState().removeCard(type);
  };
  const moveCard = (type: WorkbenchCardType, direction: "up" | "down") => {
    void useWorkbenchStore.getState().moveCard(type, direction);
  };
  const retryLayout = () => void useWorkbenchStore.getState().hydrateLayout();
  const retrySave = () => void useWorkbenchStore.getState().retrySave();
  const retryToday = () =>
    void useWorkbenchStore.getState().loadTodayCard(weekStartFor(today));
  const retryRecentClassroom = () =>
    void useWorkbenchStore.getState().loadRecentClassroom();
  const retryClassroomCode = () =>
    void useWorkbenchStore.getState().loadClassroomCodeCard();
  const retryRecommendedPractice = () =>
    void useWorkbenchStore.getState().loadRecommendedPractice();

  return {
    cards,
    layoutError,
    saveError,
    today,
    todaySlice,
    todayEntries,
    recentClassroom,
    classroomCode,
    recommendedPractice,
    addOpen,
    setAddOpen,
    addableCards,
    cardTitle,
    openAdd,
    addCard,
    removeCard,
    moveCard,
    retryLayout,
    retrySave,
    retryToday,
    retryRecentClassroom,
    retryClassroomCode,
    retryRecommendedPractice,
  };
}
