"use client";

/**
 * 运行输出面板:运行态、等待输入提示、终态(输出/报错分离呈现)、截断标
 * 注、技术失败轻标记与语言不支持说明的全状态陈列;交互运行承载交错呈现
 * 条目(输入回显带提示符前缀)与输入入口;状态与结果经 props 注入,输出
 * 仅文本渲染无 HTML 注入面。
 */
import { useTranslations } from "next-intl";

import type {
  ClassroomRunStatus,
  ClassroomRunView,
  ClassroomTranscriptItem,
} from "@/feature/classroom/validation";

import RunInteractiveInput from "./RunInteractiveInput";
import RunOutputStatus from "./RunOutputStatus";
import RunTranscript from "./RunTranscript";
import { useRunOutputPanel } from "./useRunOutputPanel";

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
  const { draft, setDraft, submitDraft } = useRunOutputPanel(onSubmitInput);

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

  return (
    <section
      data-testid="run-output-panel"
      aria-label={t("label")}
      className="border-t border-border px-4 py-3"
    >
      <RunOutputStatus
        status={status}
        result={result}
        runError={runError}
        runNotice={runNotice}
        awaitingHint={awaitingHint}
      />
      {transcript.length > 0 ? <RunTranscript transcript={transcript} /> : null}
      {inputEnabled ? (
        <RunInteractiveInput
          draft={draft}
          onDraftChange={setDraft}
          onSubmit={submitDraft}
        />
      ) : null}
    </section>
  );
}
