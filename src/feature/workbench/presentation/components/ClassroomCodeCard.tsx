"use client";

/** 课堂代码卡片内容:上次打开课堂代码的只读视图与去课堂运行入口。 */
import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { CodeViewer } from "@/feature/classroom/presentation/components/code-viewer";
import { classroomCodeHref } from "@/feature/classroom/presentation/routes";

import type { ClassroomCodeCardProps } from "./contracts";

export default function ClassroomCodeCard({
  status,
  code,
  onRetry,
}: ClassroomCodeCardProps) {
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

  if (code === null) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">
          {t("card.classroom_code.empty")}
        </p>
        <Link
          href="/classroom"
          className="text-sm font-medium text-primary hover:underline"
        >
          {t("card.classroom_code.go")}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 flex-1 truncate text-sm font-medium">
          {code.name}
        </p>
        <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
          {t(`language.${code.language}`)}
        </span>
      </div>
      <div className="max-h-80 overflow-auto rounded-lg border border-border bg-background/40">
        <CodeViewer content={code.content ?? ""} language={code.language} />
      </div>
      <div>
        <Link
          href={classroomCodeHref(code.id)}
          className="text-sm font-medium text-primary hover:underline"
        >
          {t("card.classroom_code.run")}
        </Link>
      </div>
    </div>
  );
}
