"use client";

import { useTranslations } from "next-intl";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { ToolDraft } from "@/feature/tool/domain/tool-draft";

type ToolBasicFieldsProps = {
  draft: ToolDraft;
  fieldErrors: ReadonlySet<string>;
  onDraftChange: (draft: ToolDraft) => void;
};

export default function ToolBasicFields({
  draft,
  fieldErrors,
  onDraftChange,
}: ToolBasicFieldsProps) {
  const t = useTranslations("admin");
  const fieldTone = (key: string) =>
    fieldErrors.has(key) ? "border-destructive" : "border-input";
  const errorText = (key: string) => t(`tools.error.${key}`);

  return (
    <>
      <div className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="tool-name">
          {t("tools.name")}
        </Label>
        <input
          id="tool-name"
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
          htmlFor="tool-description"
        >
          {t("tools.description")}
        </Label>
        <textarea
          id="tool-description"
          rows={3}
          value={draft.description}
          onChange={(event) =>
            onDraftChange({
              ...draft,
              description: event.target.value,
            })
          }
          className="resize-y rounded-lg border border-input bg-muted/60 p-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <Label
          className="text-xs text-muted-foreground"
          htmlFor="tool-team-developed"
        >
          {t("tools.teamDeveloped")}
        </Label>
        <Switch
          id="tool-team-developed"
          checked={draft.isTeamDeveloped}
          onCheckedChange={(checked) =>
            onDraftChange({
              ...draft,
              isTeamDeveloped: checked,
            })
          }
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label
          className="text-xs text-muted-foreground"
          htmlFor="tool-transport"
        >
          {t("tools.transport")}
        </Label>
        <select
          id="tool-transport"
          value={draft.transport}
          onChange={(event) =>
            onDraftChange({
              ...draft,
              transport: event.target.value as ToolDraft["transport"],
            })
          }
          className="h-10 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="streamable_http">{t("tools.transportHttp")}</option>
          <option value="stdio">{t("tools.transportStdio")}</option>
        </select>
      </div>
    </>
  );
}
