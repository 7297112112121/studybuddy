"use client";

import { useTranslations } from "next-intl";

import type { AdminAgentView } from "@/feature/admin/validation";
import type { ModelConfigView } from "@/feature/model-config/validation";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

type AgentBasicFieldsProps = {
  draft: AdminAgentView;
  modelConfigs: ModelConfigView[];
  modifiedFields: ReadonlySet<string>;
  fieldErrors: ReadonlySet<string>;
  disabled: boolean;
  presetLock: boolean;
  onDraftChange: (draft: AdminAgentView) => void;
};

export default function AgentBasicFields({
  draft,
  modelConfigs,
  modifiedFields,
  fieldErrors,
  disabled,
  presetLock,
  onDraftChange,
}: AgentBasicFieldsProps) {
  const t = useTranslations("admin");
  const fieldTone = (key: string) =>
    modifiedFields.has(key) ? "border-primary" : "border-input";

  return (
    <>
      {presetLock && (
        <p className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-primary">
          {t("preset.presetBadge")} · {t("preset.presetReadonlyHint")}
        </p>
      )}
      <section className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="agent-name">
          {t("panel.name")}
        </Label>
        <input
          id="agent-name"
          value={draft.name}
          disabled={disabled || presetLock}
          aria-invalid={fieldErrors.has("name") ? true : undefined}
          onChange={(event) =>
            onDraftChange({ ...draft, name: event.target.value })
          }
          className={`h-10 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 ${fieldTone("name")}`}
        />
        {fieldErrors.has("name") && (
          <p className="text-xs text-destructive">{t("error.nameRequired")}</p>
        )}
      </section>
      <section className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="agent-model">
          {t("config.fieldModelConfig")}
        </Label>
        <select
          id="agent-model"
          value={draft.modelConfigId ?? ""}
          disabled={disabled}
          aria-invalid={fieldErrors.has("modelConfigId") ? true : undefined}
          onChange={(event) =>
            onDraftChange({
              ...draft,
              modelConfigId: event.target.value,
            })
          }
          className={`h-10 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 ${fieldTone("modelConfigId")}`}
        >
          <option value="">{t("config.modelDefault")}</option>
          {modelConfigs.map((config) => (
            <option key={config.id} value={config.id}>
              {config.name}
            </option>
          ))}
        </select>
        {fieldErrors.has("modelConfigId") && (
          <p className="text-xs text-destructive">
            {t("config.error.modelConfig")}
          </p>
        )}
      </section>
      <section className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <Label
            className="text-xs text-muted-foreground"
            htmlFor="agent-memory"
          >
            {t("config.field.memoryEnabled")}
          </Label>
          <Switch
            id="agent-memory"
            checked={draft.memoryEnabled ?? false}
            disabled={disabled || presetLock}
            onCheckedChange={(checked) =>
              onDraftChange({ ...draft, memoryEnabled: checked })
            }
          />
        </div>
      </section>
      <section className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="agent-prompt">
          {t("panel.prompt")}
        </Label>
        <textarea
          id="agent-prompt"
          rows={6}
          value={draft.systemPrompt}
          disabled={disabled || presetLock}
          onChange={(event) =>
            onDraftChange({ ...draft, systemPrompt: event.target.value })
          }
          className={`resize-y rounded-lg border bg-muted/60 p-3 font-mono text-xs leading-5 outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 ${fieldTone("systemPrompt")}`}
        />
      </section>
    </>
  );
}
