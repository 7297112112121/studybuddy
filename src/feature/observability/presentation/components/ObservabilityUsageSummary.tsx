"use client";

/**
 * 观测页用量汇总区:按来源与按模型两组独立汇总,覆盖加载中、失败重试、
 * 空态与未计入条数说明。
 */
import { useTranslations } from "next-intl";

import type { ObservabilityUsageSummary } from "@/feature/observability/validation";
import type { ObservabilityLoadStatus } from "@/feature/observability/presentation/store";

type ObservabilityUsageSummaryProps = {
  summary: ObservabilityUsageSummary | null;
  status: ObservabilityLoadStatus;
  onRetry: () => void;
};

type UsageMetrics = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  uncountedCalls: number;
};

function UsageMetricsRow({ metrics }: { metrics: UsageMetrics }) {
  const t = useTranslations("admin");
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span>{t("observability.usageInput")}</span>
          <span className="font-medium text-foreground">
            {metrics.inputTokens}
          </span>
        </span>
        <span className="inline-flex items-center gap-1">
          <span>{t("observability.usageOutput")}</span>
          <span className="font-medium text-foreground">
            {metrics.outputTokens}
          </span>
        </span>
        <span className="inline-flex items-center gap-1">
          <span>{t("observability.usageTotal")}</span>
          <span className="font-medium text-foreground">
            {metrics.totalTokens}
          </span>
        </span>
      </div>
      {metrics.uncountedCalls > 0 ? (
        <p className="text-xs text-muted-foreground">
          {t("observability.usageUncounted", {
            count: metrics.uncountedCalls,
          })}
        </p>
      ) : null}
    </div>
  );
}

export default function ObservabilityUsageSummary(
  props: ObservabilityUsageSummaryProps,
) {
  const t = useTranslations("admin");
  const { summary, status, onRetry } = props;
  const hasRecords =
    summary !== null &&
    (summary.byModel.length > 0 ||
      summary.bySource.some(
        (row) => row.countedCalls + row.uncountedCalls > 0,
      ));

  return (
    <section
      aria-label={t("observability.usageSummary")}
      data-status={status}
      className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4"
    >
      <h2 className="text-base font-semibold text-foreground">
        {t("observability.usageSummary")}
      </h2>
      {status === "loading" || status === "idle" ? (
        <p className="text-sm text-muted-foreground">
          {t("observability.loading")}
        </p>
      ) : status === "error" ? (
        <div className="flex flex-col gap-2">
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
        </div>
      ) : !hasRecords ? (
        <p className="text-sm text-muted-foreground">
          {t("observability.usageSummaryEmpty")}
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              {t("observability.usageBySource")}
            </h3>
            <ul className="flex flex-col gap-2">
              {summary.bySource.map((row) => (
                <li
                  key={row.source}
                  className="flex flex-col gap-2 rounded-lg border border-border px-3 py-2"
                >
                  <span className="text-sm font-medium text-foreground">
                    {t(`observability.sources.${row.source}`)}
                  </span>
                  <UsageMetricsRow metrics={row} />
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              {t("observability.usageByModel")}
            </h3>
            <ul className="flex flex-col gap-2">
              {summary.byModel.map((row) => (
                <li
                  key={row.model}
                  className="flex flex-col gap-2 rounded-lg border border-border px-3 py-2"
                >
                  <span className="text-sm font-medium text-foreground">
                    {row.model}
                  </span>
                  <UsageMetricsRow metrics={row} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
