"use client";

/** 推荐练习卡片内容:推荐科目与章节 + 开始练习入口与空态/失败态。 */
import { useTranslations } from "next-intl";
import Link from "next/link";
import type { Route } from "next";

import { Button } from "@/components/ui/button";

import type { RecommendedPracticeCardProps } from "./contracts";

export default function RecommendedPracticeCard({
  status,
  recommendation,
  onRetry,
}: RecommendedPracticeCardProps) {
  const t = useTranslations("workbench");

  if (status === "loading") {
    return <p className="text-sm text-muted-foreground">{t("card.loading")}</p>;
  }

  if (status === "error") {
    return (
      <div role="alert" className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {t("error.cardLoadFailed")}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          {t("error.retry")}
        </Button>
      </div>
    );
  }

  if (recommendation === null) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">
          {t("card.recommended_practice.empty")}
        </p>
        <Link
          href="/bank"
          className="text-sm font-medium text-primary hover:underline"
        >
          {t("card.recommended_practice.go")}
        </Link>
      </div>
    );
  }

  const practiceHref =
    `/practice?subject=${encodeURIComponent(recommendation.subject)}&chapter=${encodeURIComponent(recommendation.chapter)}` as Route;

  return (
    <div className="flex items-center justify-between gap-3">
      <p className="min-w-0 flex-1 truncate text-sm font-medium">
        {recommendation.subject} · {recommendation.chapter}
      </p>
      <Link
        href={practiceHref}
        className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
      >
        {t("card.recommended_practice.start")}
      </Link>
    </div>
  );
}
