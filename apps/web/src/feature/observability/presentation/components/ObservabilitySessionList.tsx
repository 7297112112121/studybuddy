"use client";

/**
 * 观测会话列表:展示来源、对应用户与最近调用时间,支持选中切换、
 * 空态与加载失败重试。
 */
import { useTranslations } from "next-intl";

import type { ObservabilitySessionView } from "@/feature/observability/validation";
import type { ObservabilityLoadStatus } from "@/feature/observability/presentation/store";

type ObservabilitySessionListProps = {
  sessions: ObservabilitySessionView[];
  selectedSessionId: string | null;
  status: ObservabilityLoadStatus;
  onSelect: (sessionId: string) => void;
  onRetry: () => void;
};

function formatLastCallAt(value: string): string {
  return new Date(value).toLocaleString("zh-CN", { hour12: false });
}

export default function ObservabilitySessionList(
  props: ObservabilitySessionListProps,
) {
  const t = useTranslations("admin");
  const { sessions, selectedSessionId, status, onSelect, onRetry } = props;

  if (status === "loading" || status === "idle") {
    return (
      <section
        aria-label={t("observability.sessions")}
        className="flex flex-col gap-2"
      >
        <p className="text-sm text-muted-foreground">
          {t("observability.loading")}
        </p>
      </section>
    );
  }

  if (status === "error") {
    return (
      <section
        aria-label={t("observability.sessions")}
        className="flex flex-col gap-2"
      >
        <p className="text-sm text-destructive">
          {t("observability.loadFailed")}
        </p>
        <button
          type="button"
          className="w-fit rounded-lg border border-border px-3 py-1 text-sm hover:bg-accent active:bg-accent/80"
          onClick={onRetry}
        >
          {t("observability.retry")}
        </button>
      </section>
    );
  }

  if (sessions.length === 0) {
    return (
      <section
        aria-label={t("observability.sessions")}
        className="flex flex-col gap-2"
      >
        <p className="text-sm text-muted-foreground">
          {t("observability.empty")}
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label={t("observability.sessions")}
      className="flex flex-col gap-2"
    >
      <ul className="flex flex-col gap-2">
        {sessions.map((session) => {
          const selected = selectedSessionId === session.id;
          return (
            <li key={session.id}>
              <button
                type="button"
                aria-pressed={selected}
                className={`flex w-full flex-col gap-1 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                  selected
                    ? "border-primary bg-accent"
                    : "border-border hover:bg-accent/50 active:bg-accent/80"
                }`}
                onClick={() => onSelect(session.id)}
              >
                <span className="font-medium text-foreground">
                  {t(`observability.sources.${session.source}`)}
                </span>
                <span className="text-muted-foreground">
                  {session.userName ?? session.userId}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatLastCallAt(session.lastCallAt)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
