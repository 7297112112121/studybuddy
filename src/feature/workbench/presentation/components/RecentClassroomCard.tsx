"use client";

/** 最近课堂卡片内容:上次打开代码的名称与语言(只读)与空态/失败态。 */
import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button } from "@/components/ui/button";

import type { RecentClassroomCardProps } from "./contracts";

export default function RecentClassroomCard({
  status,
  codeName,
  language,
  onRetry,
}: RecentClassroomCardProps) {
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

  if (codeName === null || language === null) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">
          {t("card.recent_classroom.empty")}
        </p>
        <Link
          href="/classroom"
          className="text-sm font-medium text-primary hover:underline"
        >
          {t("card.recent_classroom.go")}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3">
      <p className="min-w-0 flex-1 truncate text-sm font-medium">{codeName}</p>
      <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
        {t(`language.${language}`)}
      </span>
    </div>
  );
}
