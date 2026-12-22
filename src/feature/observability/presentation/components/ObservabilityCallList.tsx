"use client";

/**
 * 会话内模型调用记录列表:同页按时间顺序呈现所选会话的全部调用记录,
 * 覆盖未选择会话、加载中、失败重试、已清理与空记录状态。
 */
import { useTranslations } from "next-intl";

import type {
  ModelCallRecordView,
  ObservabilitySessionView,
} from "@/feature/observability/validation";
import type { ObservabilityLoadStatus } from "@/feature/observability/presentation/store";
import ObservabilityCallCard from "@/feature/observability/presentation/components/ObservabilityCallCard";

type ObservabilityCallListProps = {
  session: ObservabilitySessionView | null;
  calls: ModelCallRecordView[];
  status: ObservabilityLoadStatus;
  onRetry: () => void;
};

export default function ObservabilityCallList(
  props: ObservabilityCallListProps,
) {
  const t = useTranslations("admin");
  const { session, calls, status, onRetry } = props;

  if (session === null) {
    return (
      <section aria-label={t("observability.calls")} className="min-w-0">
        <p className="text-sm text-muted-foreground">
          {t("observability.selectSessionHint")}
        </p>
      </section>
    );
  }

  if (status === "loading" || status === "idle") {
    return (
      <section aria-label={t("observability.calls")} className="min-w-0">
        <p className="text-sm text-muted-foreground">
          {t("observability.loading")}
        </p>
      </section>
    );
  }

  if (status === "notFound") {
    return (
      <section aria-label={t("observability.calls")} className="min-w-0">
        <p className="text-sm text-muted-foreground">
          {t("observability.notFound")}
        </p>
      </section>
    );
  }

  if (status === "error") {
    return (
      <section aria-label={t("observability.calls")} className="min-w-0">
        <p className="text-sm text-destructive">
          {t("observability.loadFailed")}
        </p>
        <button
          type="button"
          className="mt-2 rounded-lg border border-border px-3 py-1 text-sm hover:bg-accent active:bg-accent/80"
          onClick={onRetry}
        >
          {t("observability.retry")}
        </button>
      </section>
    );
  }

  if (calls.length === 0) {
    return (
      <section aria-label={t("observability.calls")} className="min-w-0">
        <p className="text-sm text-muted-foreground">
          {t("observability.callsEmpty")}
        </p>
      </section>
    );
  }

  return (
    <section aria-label={t("observability.calls")} className="min-w-0">
      <div className="flex flex-col gap-4">
        {calls.map((call) => (
          <ObservabilityCallCard key={call.id} call={call} />
        ))}
      </div>
    </section>
  );
}
