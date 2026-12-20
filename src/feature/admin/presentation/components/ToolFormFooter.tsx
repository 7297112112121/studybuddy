"use client";

import { useTranslations } from "next-intl";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { AdminToolView } from "@/feature/tool/validation";

type ToolFormFooterProps = {
  isNew: boolean;
  selected: AdminToolView | null;
  saveError: boolean;
  toggling: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onToggle: (tool: AdminToolView, enabled: boolean) => void;
};

export default function ToolFormFooter({
  isNew,
  selected,
  saveError,
  toggling,
  onSave,
  onDiscard,
  onToggle,
}: ToolFormFooterProps) {
  const t = useTranslations("admin");

  return (
    <div className="flex flex-col gap-2 border-t border-border px-4 py-4">
      {saveError && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <span aria-hidden>⚠</span>
          <span>{t("tools.saveFailed")}</span>
        </div>
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onSave}
          className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
        >
          {t("tools.save")}
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className="h-9 rounded-lg border border-border px-4 text-sm text-muted-foreground transition-colors hover:bg-muted active:bg-accent"
        >
          {t("panel.discard")}
        </button>
        {!isNew && selected !== null && (
          <div className="ml-auto flex items-center gap-2">
            <Switch
              id="tool-mcp-state"
              checked={selected.enabled}
              disabled={toggling}
              onCheckedChange={(checked) => onToggle(selected, checked)}
            />
            <Label
              htmlFor="tool-mcp-state"
              className="text-xs text-muted-foreground"
            >
              {selected.enabled ? t("tools.enabled") : t("tools.disabled")}
            </Label>
          </div>
        )}
      </div>
    </div>
  );
}
