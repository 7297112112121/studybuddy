"use client";

/**
 * 观测页客户端边界:store 居中接线,首轮加载会话,选中会话同页加载调用记录。
 */
import { useEffect } from "react";
import { useTranslations } from "next-intl";

import { useObservabilityStore } from "@/feature/observability/presentation/store";
import ObservabilitySessionList from "@/feature/observability/presentation/components/ObservabilitySessionList";
import ObservabilityCallList from "@/feature/observability/presentation/components/ObservabilityCallList";
import ObservabilityUsageSummary from "@/feature/observability/presentation/components/ObservabilityUsageSummary";

export default function ObservabilityPageClient() {
  const t = useTranslations("admin");
  const {
    sessions,
    sessionsStatus,
    selectedSessionId,
    sessionCalls,
    callsStatus,
    usageSummary,
    usageStatus,
    loadSessions,
    loadUsageSummary,
    selectSession,
  } = useObservabilityStore();

  useEffect(() => {
    void loadSessions();
    void loadUsageSummary();
  }, [loadSessions, loadUsageSummary]);

  const selectedSession =
    sessionCalls?.session ??
    sessions.find((session) => session.id === selectedSessionId) ??
    null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold text-foreground">
        {t("observability.title")}
      </h1>
      <ObservabilityUsageSummary
        summary={usageSummary}
        status={usageStatus}
        onRetry={() => void loadUsageSummary()}
      />
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <ObservabilitySessionList
          sessions={sessions}
          selectedSessionId={selectedSessionId}
          status={sessionsStatus}
          onSelect={(sessionId) => void selectSession(sessionId)}
          onRetry={() => void loadSessions()}
        />
        <ObservabilityCallList
          session={selectedSession}
          calls={sessionCalls?.calls ?? []}
          status={callsStatus}
          onRetry={() =>
            selectedSessionId
              ? void selectSession(selectedSessionId)
              : undefined
          }
        />
      </div>
    </div>
  );
}
