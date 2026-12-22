"use client";

/**
 * 单条模型调用记录展示:输入(系统设定/历史消息/工具定义/思考/工具调用/
 * 工具结果)与输出(思考/文本/工具调用/结束原因)分块呈现,缺失项显式提示。
 */
import { useTranslations } from "next-intl";

import type {
  ContextMessage,
  ModelCallRecordView,
} from "@/feature/observability/validation";
import ObservabilitySnapshotBlock from "@/feature/observability/presentation/components/ObservabilitySnapshotBlock";

type ObservabilityCallCardProps = {
  call: ModelCallRecordView;
};

function collectBlockContents(
  messages: ContextMessage[],
  blockType: "text" | "thinking" | "tool_call" | "tool_result",
): string[] {
  const contents: string[] = [];
  for (const message of messages) {
    for (const block of message.blocks) {
      if (block.type !== blockType) continue;
      if (block.type === "text" || block.type === "thinking") {
        contents.push(block.text);
      } else {
        contents.push(JSON.stringify(block, null, 2));
      }
    }
  }
  return contents;
}

function joinContents(contents: string[]): string {
  return contents.join("\n\n");
}

function stringifyJson(value: unknown): string {
  return value === undefined ? "" : JSON.stringify(value, null, 2);
}

export default function ObservabilityCallCard({
  call,
}: ObservabilityCallCardProps) {
  const t = useTranslations("admin");
  const messages = call.input?.messages ?? [];
  const systemMessages = messages.filter(
    (message) => message.role === "system",
  );
  const historyMessages = messages.filter(
    (message) => message.role !== "system",
  );
  const outputBlocks = call.output?.blocks ?? [];
  const missingParts = new Set<string>(call.missingParts);

  const outputThinking = outputBlocks
    .filter((block) => block.type === "thinking")
    .map((block) => block.text);
  const outputText = outputBlocks
    .filter((block) => block.type === "text")
    .map((block) => block.text);
  const outputToolCalls = outputBlocks.filter(
    (block) => block.type === "tool_call",
  );
  const totalTokens =
    call.inputTokens !== null && call.outputTokens !== null
      ? call.inputTokens + call.outputTokens
      : null;

  return (
    <article className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-card-foreground">
          {call.model}
        </h3>
        <span className="rounded bg-secondary px-2 py-1 text-xs text-secondary-foreground">
          {call.status === "complete"
            ? t("observability.statusComplete")
            : t("observability.statusIncomplete")}
        </span>
      </header>

      <section className="flex flex-wrap gap-4 text-sm">
        <div className="flex flex-col gap-1">
          <span className="text-muted-foreground">
            {t("observability.usageInput")}
          </span>
          <span className="font-medium text-foreground">
            {call.inputTokens === null
              ? t("observability.usageUnavailable")
              : call.inputTokens}
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-muted-foreground">
            {t("observability.usageOutput")}
          </span>
          <span className="font-medium text-foreground">
            {call.outputTokens === null
              ? t("observability.usageUnavailable")
              : call.outputTokens}
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-muted-foreground">
            {t("observability.usageTotal")}
          </span>
          <span className="font-medium text-foreground">
            {totalTokens === null
              ? t("observability.usageUnavailable")
              : totalTokens}
          </span>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h4 className="text-sm font-semibold text-foreground">
          {t("observability.input")}
        </h4>
        <ObservabilitySnapshotBlock
          title={t("observability.systemPrompt")}
          content={joinContents(collectBlockContents(systemMessages, "text"))}
        />
        <ObservabilitySnapshotBlock
          title={t("observability.historyMessages")}
          content={joinContents(collectBlockContents(historyMessages, "text"))}
        />
        <ObservabilitySnapshotBlock
          title={t("observability.toolDefinitions")}
          content={
            missingParts.has("toolDefinitions")
              ? t("observability.missing")
              : stringifyJson(call.input?.toolDefinitions)
          }
        />
        <ObservabilitySnapshotBlock
          title={t("observability.inputThinking")}
          content={joinContents(collectBlockContents(messages, "thinking"))}
        />
        <ObservabilitySnapshotBlock
          title={t("observability.toolCalls")}
          content={joinContents(collectBlockContents(messages, "tool_call"))}
        />
        <ObservabilitySnapshotBlock
          title={t("observability.toolResults")}
          content={joinContents(collectBlockContents(messages, "tool_result"))}
        />
      </section>

      <section className="flex flex-col gap-3">
        <h4 className="text-sm font-semibold text-foreground">
          {t("observability.output")}
        </h4>
        <ObservabilitySnapshotBlock
          title={t("observability.outputThinking")}
          content={
            missingParts.has("output")
              ? t("observability.missing")
              : joinContents(outputThinking)
          }
        />
        <ObservabilitySnapshotBlock
          title={t("observability.outputText")}
          content={
            missingParts.has("output")
              ? t("observability.missing")
              : joinContents(outputText)
          }
        />
        <ObservabilitySnapshotBlock
          title={t("observability.outputToolCalls")}
          content={
            missingParts.has("output")
              ? t("observability.missing")
              : joinContents(
                  outputToolCalls.map((block) => stringifyJson(block)),
                )
          }
        />
        <ObservabilitySnapshotBlock
          title={t("observability.finishReason")}
          content={
            call.output?.finishReason ??
            (missingParts.has("finishReason") ? t("observability.missing") : "")
          }
        />
      </section>
    </article>
  );
}
