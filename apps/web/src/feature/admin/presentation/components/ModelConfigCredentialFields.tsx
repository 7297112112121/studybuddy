"use client";

import { useTranslations } from "next-intl";

import { Label } from "@/components/ui/label";
import type { ModelConfigDraft } from "@/feature/model-config/domain/model-config-draft";

type ModelConfigCredentialFieldsProps = {
  draft: ModelConfigDraft;
  fieldErrors: ReadonlySet<string>;
  isNew: boolean;
  onDraftChange: (draft: ModelConfigDraft) => void;
};

export default function ModelConfigCredentialFields({
  draft,
  fieldErrors,
  isNew,
  onDraftChange,
}: ModelConfigCredentialFieldsProps) {
  const t = useTranslations("admin");
  const fieldTone = (key: string) =>
    fieldErrors.has(key) ? "border-destructive" : "border-input";
  const errorText = (key: string) => t(`mc.error.${key}`);

  return (
    <>
      <div className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="mc-api-key">
          {t("mc.apiKey")}
        </Label>
        <input
          id="mc-api-key"
          type="password"
          value={draft.apiKey}
          placeholder={isNew ? undefined : t("mc.apiKeyPlaceholder")}
          aria-invalid={fieldErrors.has("apiKey") ? true : undefined}
          onChange={(event) =>
            onDraftChange({
              ...draft,
              apiKey: event.target.value,
            })
          }
          className={`h-10 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("apiKey")}`}
        />
        {fieldErrors.has("apiKey") && (
          <p className="text-xs text-destructive">{errorText("apiKey")}</p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="mc-base-url">
          {t("mc.baseUrl")}
        </Label>
        <input
          id="mc-base-url"
          value={draft.baseUrl}
          onChange={(event) =>
            onDraftChange({
              ...draft,
              baseUrl: event.target.value,
            })
          }
          className="h-10 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label
          className="text-xs text-muted-foreground"
          htmlFor="mc-context-limit"
        >
          {t("mc.contextLimit")}
        </Label>
        <input
          id="mc-context-limit"
          type="number"
          min={0}
          step={1}
          value={draft.contextLimit}
          placeholder={t("mc.contextLimitPlaceholder")}
          onChange={(event) =>
            onDraftChange({
              ...draft,
              contextLimit: event.target.value,
            })
          }
          className="h-10 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
    </>
  );
}
