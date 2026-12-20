"use client";

import { useTranslations } from "next-intl";

import { Label } from "@/components/ui/label";
import type { ToolDraft } from "@/feature/tool/domain/tool-draft";

type ToolHttpFieldsProps = {
  draft: ToolDraft;
  fieldErrors: ReadonlySet<string>;
  onDraftChange: (draft: ToolDraft) => void;
};

export default function ToolHttpFields({
  draft,
  fieldErrors,
  onDraftChange,
}: ToolHttpFieldsProps) {
  const t = useTranslations("admin");
  const fieldTone = (key: string) =>
    fieldErrors.has(key) ? "border-destructive" : "border-input";
  const errorText = (key: string) => t(`tools.error.${key}`);

  return (
    <>
      <div className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="tool-url">
          {t("tools.url")}
        </Label>
        <input
          id="tool-url"
          value={draft.url}
          aria-invalid={fieldErrors.has("url") ? true : undefined}
          onChange={(event) =>
            onDraftChange({
              ...draft,
              url: event.target.value,
            })
          }
          className={`h-10 rounded-lg border bg-muted/60 px-3 font-mono text-xs outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("url")}`}
        />
        {fieldErrors.has("url") && (
          <p className="text-xs text-destructive">{errorText("url")}</p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="tool-headers">
          {t("tools.headers")}
        </Label>
        <textarea
          id="tool-headers"
          rows={3}
          value={draft.headersText}
          placeholder='{"Authorization": "Bearer …"}'
          aria-invalid={fieldErrors.has("headers") ? true : undefined}
          onChange={(event) =>
            onDraftChange({
              ...draft,
              headersText: event.target.value,
            })
          }
          className={`resize-y rounded-lg border bg-muted/60 p-3 font-mono text-xs leading-5 outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("headers")}`}
        />
        {fieldErrors.has("headers") && (
          <p className="text-xs text-destructive">{errorText("headers")}</p>
        )}
      </div>
    </>
  );
}
