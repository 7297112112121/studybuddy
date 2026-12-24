"use client";

import { useTranslations } from "next-intl";

type BusinessIntroColumnProps = {
  loadError: boolean;
  saveError: boolean;
  onRetry: () => void;
};

export default function BusinessIntroColumn({
  loadError,
  saveError,
  onRetry,
}: BusinessIntroColumnProps) {
  const t = useTranslations("admin.gradingBinding");

  return (
    <section className="flex min-w-0 flex-1 flex-col border-r border-border">
      <div className="border-b border-border px-4 py-3 text-sm font-semibold">
        {t("introTitle")}
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <p className="text-sm text-muted-foreground">{t("businessDesc")}</p>
        {loadError ? (
          <div
            role="alert"
            data-testid="business-load-error"
            className="mt-6 flex items-center gap-2"
          >
            <span className="text-xs text-destructive">{t("loadFailed")}</span>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive"
            >
              {t("retry")}
            </button>
          </div>
        ) : null}
        {saveError ? (
          <p
            role="alert"
            className="mt-6 text-xs text-destructive"
            data-testid="business-save-error"
          >
            {t("saveFailed")}
          </p>
        ) : null}
      </div>
    </section>
  );
}
