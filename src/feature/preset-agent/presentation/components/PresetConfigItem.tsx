"use client";

import { useTranslations } from "next-intl";

import type { PresetAgentView } from "@/feature/preset-agent/validation";

type PresetConfigItemProps = {
  preset: PresetAgentView;
  adding: boolean;
  disabled: boolean;
  failed: boolean;
  onConfirm: () => void;
};

export default function PresetConfigItem({
  preset,
  adding,
  disabled,
  failed,
  onConfirm,
}: PresetConfigItemProps) {
  const t = useTranslations("admin");

  return (
    <li
      data-testid={`preset-config-${preset.presetId}`}
      className="rounded-lg border border-border p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-foreground">{preset.name}</p>
        {preset.added ? (
          <span
            aria-disabled="true"
            data-testid={`preset-config-added-${preset.presetId}`}
            className="shrink-0 cursor-not-allowed rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary opacity-40 select-none"
          >
            {t("preset.added")}
          </span>
        ) : (
          /* 确认钮为普通 button,AlertDialogAction 点击自动关弹窗会吞失败行内条 */
          <button
            type="button"
            data-testid={`preset-confirm-add-${preset.presetId}`}
            disabled={disabled}
            onClick={onConfirm}
            className="shrink-0 rounded-lg border border-primary/50 bg-transparent px-2.5 py-1 text-[11px] font-medium text-primary transition-colors hover:bg-primary/10 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {adding ? t("preset.adding") : t("preset.confirmAdd")}
          </button>
        )}
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">
        {preset.description}
      </p>
      {preset.systemPrompt ? (
        <pre
          title={preset.systemPrompt}
          data-testid={`preset-config-prompt-${preset.presetId}`}
          className="mt-2 line-clamp-4 overflow-hidden rounded-md border border-border bg-muted/40 p-2 font-sans text-[11px] leading-4 whitespace-pre-wrap text-muted-foreground"
        >
          {preset.systemPrompt}
        </pre>
      ) : null}
      <p
        data-testid={`preset-config-chat-${preset.presetId}`}
        className="mt-2 text-[11px] text-muted-foreground"
      >
        {preset.chatConfig
          ? t("preset.chatConfigCustom")
          : t("preset.chatConfigDefault")}
      </p>
      {failed && (
        <p
          role="alert"
          data-testid={`preset-add-error-${preset.presetId}`}
          className="mt-2 rounded-lg border border-destructive/40 bg-destructive/10 px-2 py-1.5 text-[11px] text-destructive"
        >
          {t("preset.addFailed")}
        </p>
      )}
    </li>
  );
}
