"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { ROUTES } from "@/config/routes";
import type { PracticeScope } from "@/feature/practice/presentation/store";

export function PracticeEntryHint() {
  const t = useTranslations("practice");

  return (
    <div
      className="flex h-full items-center justify-center p-6"
      data-testid="practice-page"
    >
      <p className="text-sm text-muted-foreground">{t("page.entryHint")}</p>
    </div>
  );
}

export function PracticeLoadErrorView({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("practice");

  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-4 p-16 text-center"
      data-testid="practice-page"
    >
      <p className="text-sm text-muted-foreground">{t("page.loadFailed")}</p>
      <Button onClick={onRetry}>{t("page.retry")}</Button>
    </div>
  );
}

export function PracticeEmptyView() {
  const t = useTranslations("practice");

  return (
    <div
      className="flex flex-col items-center gap-4 p-16 text-center"
      data-testid="practice-empty"
    >
      <p className="text-sm text-muted-foreground">{t("page.emptyGuide")}</p>
      <Button asChild>
        <Link href={ROUTES.workbench}>{t("page.goChat")}</Link>
      </Button>
    </div>
  );
}

export function PracticeRoundEntryView({
  scope,
  onStart,
}: {
  scope: PracticeScope | null;
  onStart: () => void;
}) {
  const t = useTranslations("practice");

  return (
    <div
      className="flex flex-col items-center gap-4 p-16 text-center"
      data-testid="practice-round-entry"
    >
      <p className="text-sm text-foreground">
        {scope ? `${scope.subject} · ${scope.chapter}` : null}
      </p>
      <Button onClick={onStart}>{t("page.startPractice")}</Button>
    </div>
  );
}

export function PracticeCompletedView({
  onRestart,
}: {
  onRestart: () => void;
}) {
  const t = useTranslations("practice");

  return (
    <div
      className="flex flex-col items-center gap-4 p-16 text-center"
      data-testid="practice-completed"
    >
      <p className="text-base font-semibold text-foreground">
        {t("page.completedTitle")}
      </p>
      <p className="text-sm text-muted-foreground">{t("page.completedBody")}</p>
      <Button onClick={onRestart}>{t("page.restartPractice")}</Button>
    </div>
  );
}
