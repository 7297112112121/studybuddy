"use client";

/**
 * 运行输出面板:运行态、终态(输出/报错分离呈现)、截断标注、技术失败轻
 * 标记与语言不支持说明的全状态陈列;状态与结果经 props 注入,无自持状态,
 * 输出仅文本渲染无 HTML 注入面。
 */
import { useTranslations } from "next-intl";

import type {
  ClassroomRunStatus,
  ClassroomRunView,
} from "@/feature/classroom/validation";

interface RunOutputPanelProps {
  /** 运行态词汇:空闲无呈现,运行中呈运行态,终态随结果呈现。 */
  status: "idle" | "running" | ClassroomRunStatus;
  /** 终态结果:空闲且无结果不呈现面板。 */
  result: ClassroomRunView | null;
  /** 技术失败轻标记(非弹窗)。 */
  runError: boolean;
  /** 语言不支持说明提示词汇,null 无。 */
  runNotice: "unsupported" | null;
}

export function RunOutputPanel({
  status,
  result,
  runError,
  runNotice,
}: RunOutputPanelProps) {
  const t = useTranslations("classroom.runPanel");

  const idle =
    status === "idle" && result === null && !runError && runNotice === null;
  if (idle) {
    return null;
  }

  return (
    <section
      data-testid="run-output-panel"
      aria-label={t("label")}
      className="border-t border-border px-4 py-3"
    >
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
      {result?.status === "timeout" ? (
        <p
          data-testid="run-status-message"
          className="text-sm text-destructive"
        >
          {t("timeout")}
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
    </section>
  );
}
