"use client";

import { useTranslations } from "next-intl";

import { Switch } from "@/components/ui/switch";
import { SKINS, type Skin } from "@/config/skin";

type BackgroundControlsProps = {
  animationEnabled: boolean;
  animationAvailable: boolean;
  applyDisabled: boolean;
  saveFailed: boolean;
  currentSkin: Skin;
  onAnimationChange: (checked: boolean) => void;
  onApply: () => void;
  onSkinSelect: (skin: Skin) => void;
};

export default function BackgroundControls({
  animationEnabled,
  animationAvailable,
  applyDisabled,
  saveFailed,
  currentSkin,
  onAnimationChange,
  onApply,
  onSkinSelect,
}: BackgroundControlsProps) {
  const t = useTranslations("admin.background");

  return (
    <section className="flex w-[220px] shrink-0 flex-col gap-4 border-r border-border p-4">
      <div className="flex flex-col gap-2">
        <span className="text-sm">{t("skinLabel")}</span>
        <div
          role="radiogroup"
          aria-label={t("skinLabel")}
          className="flex flex-col gap-2"
        >
          {SKINS.map((skin) => {
            const current = currentSkin === skin;
            return (
              <button
                key={skin}
                type="button"
                role="radio"
                aria-checked={current}
                data-testid={`skin-${skin}`}
                onClick={() => onSkinSelect(skin)}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                  current
                    ? "border-primary bg-primary/10 font-medium text-primary"
                    : "border-border hover:border-primary/50"
                }`}
              >
                <span>{t(skin)}</span>
                {current && (
                  <span
                    data-testid={`skin-current-${skin}`}
                    className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary"
                  >
                    {t("skinCurrentBadge")}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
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
