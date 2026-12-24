"use client";

import { useTranslations } from "next-intl";

import { Label } from "@/components/ui/label";
import type { CredentialTypeItem } from "@/share/ai/agent-client";
import type { ModelConfigDraft } from "@/feature/model-config/domain/model-config-draft";

type ModelConfigIdentifierFieldsProps = {
  draft: ModelConfigDraft;
  credentialTypes: CredentialTypeItem[];
  fieldErrors: ReadonlySet<string>;
  onDraftChange: (draft: ModelConfigDraft) => void;
};

export default function ModelConfigIdentifierFields({
  draft,
  credentialTypes,
  fieldErrors,
  onDraftChange,
}: ModelConfigIdentifierFieldsProps) {
  const t = useTranslations("admin");
  const fieldTone = (key: string) =>
    fieldErrors.has(key) ? "border-destructive" : "border-input";
  const errorText = (key: string) => t(`mc.error.${key}`);

  return (
    <>
      <div className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="mc-name">
          {t("mc.name")}
        </Label>
        <input
          id="mc-name"
          value={draft.name}
          aria-invalid={fieldErrors.has("name") ? true : undefined}
          onChange={(event) =>
            onDraftChange({
              ...draft,
              name: event.target.value,
            })
          }
          className={`h-10 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("name")}`}
        />
        {fieldErrors.has("name") && (
          <p className="text-xs text-destructive">{errorText("name")}</p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <Label
          className="text-xs text-muted-foreground"
          htmlFor="mc-provider-type"
        >
          {t("mc.providerType")}
        </Label>
        <select
          id="mc-provider-type"
          value={draft.providerType}
          aria-invalid={fieldErrors.has("providerType") ? true : undefined}
          onChange={(event) =>
            onDraftChange({
              ...draft,
              providerType: event.target.value,
            })
          }
          className={`h-10 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("providerType")}`}
        >
          <option value="">{t("mc.providerTypeDefault")}</option>
          {credentialTypes.map((type) => (
            <option key={type.type} value={type.type}>
              {type.title}
            </option>
          ))}
        </select>
        {fieldErrors.has("providerType") && (
          <p className="text-xs text-destructive">
            {errorText("providerType")}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="mc-model">
          {t("mc.model")}
        </Label>
        <input
          id="mc-model"
          value={draft.model}
          aria-invalid={fieldErrors.has("model") ? true : undefined}
          onChange={(event) =>
            onDraftChange({
              ...draft,
              model: event.target.value,
            })
          }
          className={`h-10 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("model")}`}
        />
        {fieldErrors.has("model") && (
          <p className="text-xs text-destructive">{errorText("model")}</p>
        )}
      </div>
    </>
  );
}
