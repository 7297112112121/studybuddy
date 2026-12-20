"use client";

import { useTranslations } from "next-intl";

import type {
  ClassroomRunStatus,
  ClassroomRunView,
} from "@/feature/classroom/validation";

type RunOutputStatusProps = {
  /** 运行态词汇:空闲无呈现,运行中/等待输入呈运行态,终态随结果呈现。 */
  status: "idle" | "running" | "awaiting" | ClassroomRunStatus;
  /** 终态结果:空闲且无结果不呈现面板。 */
  result: ClassroomRunView | null;
  /** 技术失败轻标记(非弹窗)。 */
  runError: boolean;
  /** 语言不支持说明提示词汇,null 无。 */
  runNotice: "unsupported" | null;
  /** 等待输入提示在场标记。 */
  awaitingHint?: boolean;
};

export default function RunOutputStatus({
  status,
  result,
  runError,
  runNotice,
  awaitingHint = false,
}: RunOutputStatusProps) {
  const t = useTranslations("classroom.runPanel");

  return (
    <>
      {runNotice === "unsupported" ? (
        <p data-testid="run-notice" className="text-sm text-muted-foreground">
          {t("unsupported")}
        </p>
      ) : null}
      {runError ? (
        <p
          data-testid="run-error-marker"
          role="alert"
          className="text-sm text-destructive"
        >
          {t("runError")}
        </p>
      ) : null}
      {status === "running" ? (
        <p className="text-sm text-muted-foreground">{t("running")}</p>
      ) : null}
      {status === "awaiting" ? (
        <p data-testid="run-awaiting" className="text-sm text-muted-foreground">
          {t("awaiting")}
        </p>
      ) : null}
      {awaitingHint ? (
        <p
          data-testid="run-awaiting-hint"
          className="text-sm text-muted-foreground"
        >
          {t("awaitingHint")}
        </p>
      ) : null}
      {result?.status === "timeout" ? (
        <p
          data-testid="run-status-message"
          className="text-sm text-destructive"
        >
          {/* CPU 上限与墙钟兜底两路径同 status=timeout,秒数按实际耗时插值 */}
          {t("timeout", {
            seconds: Math.max(1, Math.round(result.durationMs / 1000)),
          })}
        </p>
      ) : null}
      {result?.status === "terminated" ? (
        <p
          data-testid="run-status-message"
          className="text-sm text-muted-foreground"
        >
          {t("terminated")}
        </p>
      ) : null}
      {result?.status === "failed" ? (
        <p
          data-testid="run-status-message"
          className="text-sm text-destructive"
        >
          {`${t("failed")}${result.message ?? ""}`}
        </p>
      ) : null}
      {result?.stdout !== null && result?.stdout !== undefined ? (
        <pre
          data-testid="run-stdout"
          className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 font-mono text-sm text-foreground"
        >
          {result.stdout}
        </pre>
      ) : null}
      {result?.stderr !== null && result?.stderr !== undefined ? (
        <pre
          data-testid="run-stderr"
          className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 font-mono text-sm text-destructive"
        >
          {result.stderr}
        </pre>
      ) : null}
      {result?.truncated ? (
        <p
          data-testid="run-truncated"
          className="mt-2 text-xs text-muted-foreground"
        >
          {t("truncated")}
        </p>
      ) : null}
    </>
  );
}
