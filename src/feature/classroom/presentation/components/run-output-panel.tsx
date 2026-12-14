"use client";

/**
 * 运行输出面板:运行态、等待输入提示、终态(输出/报错分离呈现)、截断标
 * 注、技术失败轻标记与语言不支持说明的全状态陈列;交互运行承载交错呈现
 * 条目(输入回显带提示符前缀)与输入入口;状态与结果经 props 注入,输出
 * 仅文本渲染无 HTML 注入面。
 */
import { useState } from "react";
import { useTranslations } from "next-intl";

import type {
  ClassroomRunStatus,
  ClassroomRunView,
  ClassroomTranscriptItem,
} from "@/feature/classroom/validation";

interface RunOutputPanelProps {
  /** 运行态词汇:空闲无呈现,运行中/等待输入呈运行态,终态随结果呈现。 */
  status: "idle" | "running" | "awaiting" | ClassroomRunStatus;
  /** 终态结果:空闲且无结果不呈现面板。 */
  result: ClassroomRunView | null;
  /** 技术失败轻标记(非弹窗)。 */
  runError: boolean;
  /** 语言不支持说明提示词汇,null 无。 */
  runNotice: "unsupported" | null;
  /** 交错呈现条目:输入回显与程序输出按序陈列。 */
  transcript?: ClassroomTranscriptItem[];
  /** 等待输入提示在场标记。 */
  awaitingHint?: boolean;
  /** 输入入口启用:运行阶段为真,程序结束后停用。 */
  inputEnabled?: boolean;
  /** 输入提交回调。 */
  onSubmitInput?: (text: string) => void;
}

export function RunOutputPanel({
  status,
  result,
  runError,
  runNotice,
  transcript = [],
  awaitingHint = false,
  inputEnabled = false,
  onSubmitInput,
}: RunOutputPanelProps) {
  const t = useTranslations("classroom.runPanel");
  const [draft, setDraft] = useState("");

  const idle =
    status === "idle" &&
    result === null &&
    !runError &&
    runNotice === null &&
    transcript.length === 0 &&
    !awaitingHint;
  if (idle) {
    return null;
  }

  const submitDraft = () => {
    onSubmitInput?.(draft);
    setDraft("");
  };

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
      {transcript.length > 0 ? (
        <div
          data-testid="run-transcript"
          className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 font-mono text-sm text-foreground"
        >
          {transcript.map((item, index) =>
            item.kind === "input" ? (
              <div
                key={index}
                data-testid="transcript-input"
                className="text-muted-foreground"
              >
                {`> ${item.text}`}
              </div>
            ) : item.kind === "output" ? (
              <div key={index} data-testid="transcript-output">
                {item.text}
              </div>
            ) : (
              <div
                key={index}
                data-testid="transcript-error"
                className="text-destructive"
              >
                {item.text}
              </div>
            ),
          )}
        </div>
      ) : null}
      {inputEnabled ? (
        <div className="mt-2 flex gap-2">
          <input
            data-testid="run-interactive-input"
            value={draft}
            aria-label={t("inputLabel")}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                submitDraft();
              }
            }}
            className="h-9 flex-1 rounded-md border border-input bg-transparent px-3 text-sm"
          />
          <button
            type="button"
            data-testid="run-interactive-submit"
            onClick={submitDraft}
            className="rounded-md bg-primary px-3 text-sm text-primary-foreground"
          >
            {t("inputSubmit")}
          </button>
        </div>
      ) : null}
    </section>
  );
}
