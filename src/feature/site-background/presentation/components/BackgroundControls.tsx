"use client";

import { useTranslations } from "next-intl";

import { Switch } from "@/components/ui/switch";

type BackgroundControlsProps = {
  animationEnabled: boolean;
  animationAvailable: boolean;
  applyDisabled: boolean;
  saveFailed: boolean;
  onAnimationChange: (checked: boolean) => void;
  onApply: () => void;
};

export default function BackgroundControls({
  animationEnabled,
  animationAvailable,
  applyDisabled,
  saveFailed,
  onAnimationChange,
  onApply,
}: BackgroundControlsProps) {
  const t = useTranslations("admin.background");

  return (
    <section className="flex w-[220px] shrink-0 flex-col gap-4 border-r border-border p-4">
      <div className="flex flex-col gap-1">
        <label className="flex items-center gap-3 text-sm">
          <span>{t("animationLabel")}</span>
          <Switch
            data-testid="animation-switch"
            checked={animationEnabled}
            disabled={!animationAvailable}
            onCheckedChange={onAnimationChange}
          />
        </label>
        {!animationAvailable && (
          <p
            data-testid="animation-unavailable"
            className="text-xs text-muted-foreground"
          >
            {t("animationUnavailableHint")}
          </p>
        )}
      </div>
      <button
        type="button"
        data-testid="use-background"
        disabled={applyDisabled}
        onClick={onApply}
        className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {t("useThisBackground")}
      </button>
      {saveFailed && (
        <p data-testid="background-save-error">{t("saveError")}</p>
      )}
    </section>
  );
}
