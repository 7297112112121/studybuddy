"use client";

/**
 * 工作台屏组合层:标题行(标题 + 添加卡片入口)、保存失败提示、整屏失败/
 * 空摆放/三卡装配与添加弹窗接线;状态与读编排归 useWorkbenchScreen/store。
 */
import { useTranslations } from "next-intl";
import { useStore } from "better-auth/react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/feature/auth/infrastructure/better-auth.client";

import AddCardDialog from "./AddCardDialog";
import ClassroomCodeCard from "./ClassroomCodeCard";
import RecentClassroomCard from "./RecentClassroomCard";
import RecommendedPracticeCard from "./RecommendedPracticeCard";
import TodayScheduleCard from "./TodayScheduleCard";
import WorkbenchCard from "./WorkbenchCard";
import { useWorkbenchScreen } from "./useWorkbenchScreen";

export default function WorkbenchScreen() {
  const t = useTranslations("workbench");
  const { data: session } = useStore(authClient.useSession);
  const {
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
  } = useWorkbenchScreen();

  return (
    <main
      data-testid="workbench-screen"
      className="flex min-h-full flex-1 flex-col gap-6 p-4 text-foreground md:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-foreground">
          {t("page.title")}
        </h1>
        <div className="flex items-center gap-3">
          {session ? (
            <span
              data-testid="session-account"
              className="text-sm text-muted-foreground"
            >
              {session.user.username}
            </span>
          ) : null}
          <Button type="button" data-testid="add-card-open" onClick={openAdd}>
            {t("page.addCard")}
          </Button>
        </div>
      </div>
      {saveError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <span>{t("page.saveFailed")}</span>
          <Button type="button" variant="outline" size="sm" onClick={retrySave}>
            {t("error.retry")}
          </Button>
        </div>
      ) : null}
      {layoutError ? (
        <div
          role="alert"
          className="flex flex-col items-center gap-4 py-16 text-center"
        >
          <p className="text-sm text-muted-foreground">
            {t("error.loadFailed")}
          </p>
          <Button type="button" onClick={retryLayout}>
            {t("error.retry")}
          </Button>
        </div>
      ) : cards === null ? (
        <p className="py-16 text-center text-sm text-muted-foreground">
          {t("card.loading")}
        </p>
      ) : cards.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <p className="text-sm text-muted-foreground">{t("page.empty")}</p>
          <Button type="button" onClick={openAdd}>
            {t("page.addCard")}
          </Button>
        </div>
      ) : (
        <div
          data-testid="workbench-cards"
          className="flex flex-col gap-6"
          aria-label={t("page.title")}
        >
          {cards.map((cardType, index) => (
            <WorkbenchCard
              key={cardType}
              cardType={cardType}
              title={cardTitle(cardType)}
              canMoveUp={index > 0}
              canMoveDown={index < cards.length - 1}
              onMoveUp={() => moveCard(cardType, "up")}
              onMoveDown={() => moveCard(cardType, "down")}
              onRemove={() => removeCard(cardType)}
            >
              {cardType === "today_schedule" ? (
                <TodayScheduleCard
                  status={todaySlice.status}
                  today={today}
                  entries={todayEntries}
                  onRetry={retryToday}
                />
              ) : null}
              {cardType === "recent_classroom" ? (
                <RecentClassroomCard
                  status={recentClassroom.status}
                  codeName={recentClassroom.codeName}
                  language={recentClassroom.language}
                  onRetry={retryRecentClassroom}
                />
              ) : null}
              {cardType === "classroom_code" ? (
                <ClassroomCodeCard
                  status={classroomCode.status}
                  code={classroomCode.code}
                  onRetry={retryClassroomCode}
                />
              ) : null}
              {cardType === "recommended_practice" ? (
                <RecommendedPracticeCard
                  status={recommendedPractice.status}
                  recommendation={recommendedPractice.recommendation}
                  onRetry={retryRecommendedPractice}
                />
              ) : null}
            </WorkbenchCard>
          ))}
        </div>
      )}
      <AddCardDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        addableCards={addableCards}
        onAdd={addCard}
      />
    </main>
  );
}
