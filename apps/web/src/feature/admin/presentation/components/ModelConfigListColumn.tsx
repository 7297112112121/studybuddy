"use client";

import { useTranslations } from "next-intl";

import type { ModelConfigView } from "@/feature/model-config/validation";

type ModelConfigListColumnProps = {
  configs: ModelConfigView[];
  selectedId: string | null;
  loadError: boolean;
  onCreate: () => void;
  onSelect: (id: string) => void;
  onRetry: () => void;
};

export default function ModelConfigListColumn({
  configs,
  selectedId,
  loadError,
  onCreate,
  onSelect,
  onRetry,
}: ModelConfigListColumnProps) {
  const t = useTranslations("admin");

  return (
    <aside className="flex w-[280px] shrink-0 flex-col border-r border-border">
      <div className="p-4">
        <button
          type="button"
          onClick={onCreate}
          className="h-10 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
        >
          {t("mc.create")}
        </button>
      </div>
      <div className="flex-1 overflow-y-auto pb-2">
        {loadError ? (
          <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
            <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <span aria-hidden>⚠</span>
              <span>{t("mc.loadFailed")}</span>
              <button
                type="button"
                onClick={onRetry}
                className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 active:scale-95"
              >
                {t("mc.retry")}
              </button>
            </div>
          </div>
        ) : configs.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-muted-foreground">
            {t("mc.emptyList")}
          </p>
        ) : (
          configs.map((config) => {
            const active = config.id === selectedId;
            return (
              <button
                key={config.id}
                type="button"
                onClick={() => onSelect(config.id)}
                className={`flex w-full flex-col gap-1 border-l-2 px-4 py-2.5 text-left transition-colors ${
                  active
                    ? "border-primary bg-accent"
                    : "border-transparent hover:bg-muted active:bg-accent"
                }`}
              >
                <span className="truncate text-sm font-medium">
                  {config.name}
                </span>
                <span className="truncate text-[11px] text-muted-foreground">
                  {config.providerType} / {config.model}
                </span>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
