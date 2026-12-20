"use client";

import { useTranslations } from "next-intl";

type ClassroomLoadingViewProps = {
  loadError: boolean;
  onRetry: () => void;
};

export default function ClassroomLoadingView({
  loadError,
  onRetry,
}: ClassroomLoadingViewProps) {
  const t = useTranslations("classroom");

  return (
    <main className="flex h-[calc(100vh-4rem)] items-center justify-center">
      {loadError ? (
        <div className="flex items-center gap-3">
          <span role="alert" className="text-sm text-destructive">
            {t("loadError")}
          </span>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg bg-muted px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted/70"
          >
            {t("retry")}
          </button>
        </div>
      ) : (
        <span className="text-sm text-muted-foreground">{t("loading")}</span>
      )}
    </main>
  );
}
