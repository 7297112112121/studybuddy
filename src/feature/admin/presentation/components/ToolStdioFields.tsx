"use client";

import { useTranslations } from "next-intl";

import { Label } from "@/components/ui/label";
import type { ToolDraft } from "@/feature/tool/domain/tool-draft";

type ToolStdioFieldsProps = {
  draft: ToolDraft;
  fieldErrors: ReadonlySet<string>;
  onDraftChange: (draft: ToolDraft) => void;
};

export default function ToolStdioFields({
  draft,
  fieldErrors,
  onDraftChange,
}: ToolStdioFieldsProps) {
  const t = useTranslations("admin");
  const fieldTone = (key: string) =>
    fieldErrors.has(key) ? "border-destructive" : "border-input";
  const errorText = (key: string) => t(`tools.error.${key}`);

  return (
    <>
      <div className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="tool-command">
          {t("tools.command")}
        </Label>
        <input
          id="tool-command"
          value={draft.command}
          aria-invalid={fieldErrors.has("command") ? true : undefined}
          onChange={(event) =>
            onDraftChange({
              ...draft,
              command: event.target.value,
            })
          }
          className={`h-10 rounded-lg border bg-muted/60 px-3 font-mono text-xs outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("command")}`}
        />
        {fieldErrors.has("command") && (
          <p className="text-xs text-destructive">{errorText("command")}</p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="tool-args">
          {t("tools.args")}
        </Label>
        <textarea
          id="tool-args"
          rows={2}
          value={draft.argsText}
          placeholder='["run", "--rm", "srv"]'
          aria-invalid={fieldErrors.has("args") ? true : undefined}
          onChange={(event) =>
            onDraftChange({
              ...draft,
              argsText: event.target.value,
            })
          }
          className={`resize-y rounded-lg border bg-muted/60 p-3 font-mono text-xs leading-5 outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("args")}`}
        />
        {fieldErrors.has("args") && (
          <p className="text-xs text-destructive">{errorText("args")}</p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="tool-env">
          {t("tools.env")}
        </Label>
        <textarea
          id="tool-env"
          rows={3}
          value={draft.envText}
          placeholder='{"API_KEY": "…"}'
          aria-invalid={fieldErrors.has("env") ? true : undefined}
          onChange={(event) =>
            onDraftChange({
              ...draft,
              envText: event.target.value,
            })
          }
          className={`resize-y rounded-lg border bg-muted/60 p-3 font-mono text-xs leading-5 outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("env")}`}
        />
        {fieldErrors.has("env") && (
          <p className="text-xs text-destructive">{errorText("env")}</p>
        )}
      </div>
    </>
  );
}
