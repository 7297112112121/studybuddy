"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

type CalendarPageHeaderProps = {
  pageView: "calendar" | "plan";
  onViewChange: (view: "calendar" | "plan") => void;
  onCreate: () => void;
};

export default function CalendarPageHeader({
  pageView,
  onViewChange,
  onCreate,
}: CalendarPageHeaderProps) {
  const t = useTranslations("calendar");

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold text-foreground">
          {t("page.title")}
        </h1>
        <div className="flex h-9 items-center gap-1 rounded-lg bg-muted p-1 text-sm">
          {(
            [
              ["calendar", t("viewToggle.calendar")],
              ["plan", t("viewToggle.plan")],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={pageView === value}
              onClick={() => onViewChange(value)}
              className={`rounded-md px-3 py-1 transition-colors ${
                pageView === value
                  ? "bg-background font-medium shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <Button onClick={onCreate}>{t("page.createEntry")}</Button>
    </div>
  );
}
