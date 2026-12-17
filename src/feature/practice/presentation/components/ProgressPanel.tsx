"use client";

/**
 * 进度统计面板(布局蓝本侧栏 4 区):已答/已跳过/总数;跳过不算已答
 * (BR-10),两计数分开呈现。
 */
import { useTranslations } from "next-intl";

type ProgressPanelProps = {
  answeredCount: number;
  skippedCount: number;
  total: number;
};

export default function ProgressPanel({
  answeredCount,
  skippedCount,
  total,
}: ProgressPanelProps) {
  const t = useTranslations("practice");
  return (
    <div
      className="flex h-24 flex-none flex-col justify-center gap-1 rounded-xl border border-border bg-card px-6"
      data-testid="practice-progress-panel"
    >
      <p className="text-sm font-medium text-foreground">
        {t("page.totalLabel")} {total} {t("page.questionsUnit")}
      </p>
      <p className="text-xs text-muted-foreground">
        {t("page.answeredLabel")} {answeredCount} · {t("page.skippedLabel")}{" "}
        {skippedCount}
      </p>
    </div>
  );
}
