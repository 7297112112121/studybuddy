"use client";

import { useTranslations } from "next-intl";

type RunInteractiveInputProps = {
  draft: string;
  onDraftChange: (value: string) => void;
  onSubmit: () => void;
};

export default function RunInteractiveInput({
  draft,
  onDraftChange,
  onSubmit,
}: RunInteractiveInputProps) {
  const t = useTranslations("classroom.runPanel");

  return (
    <div className="mt-2 flex gap-2">
      <input
        data-testid="run-interactive-input"
        value={draft}
        aria-label={t("inputLabel")}
        onChange={(event) => onDraftChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            onSubmit();
          }
        }}
        className="h-9 flex-1 rounded-md border border-input bg-transparent px-3 text-sm"
      />
      <button
        type="button"
        data-testid="run-interactive-submit"
        onClick={onSubmit}
        className="rounded-md bg-primary px-3 text-sm text-primary-foreground"
      >
        {t("inputSubmit")}
      </button>
    </div>
  );
}
