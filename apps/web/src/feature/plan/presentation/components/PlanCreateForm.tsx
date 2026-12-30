"use client";

import { useTranslations } from "next-intl";

import { Button } from "@studybuddy/ui";
import { Input } from "@studybuddy/ui";
import { Label } from "@studybuddy/ui";

type PlanCreateFormProps = {
  draft: string;
  creating: boolean;
  onDraftChange: (value: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
};

export default function PlanCreateForm({
  draft,
  creating,
  onDraftChange,
  onConfirm,
  onCancel,
}: PlanCreateFormProps) {
  const t = useTranslations("plan");

  return (
    <div className="flex items-center gap-2">
      <Label htmlFor="plan-create-input">{t("switcher.createLabel")}</Label>
      <Input
        id="plan-create-input"
        value={draft}
        onChange={(event) => onDraftChange(event.target.value)}
        className="h-8 w-40"
      />
      <Button type="button" size="sm" disabled={creating} onClick={onConfirm}>
        {t("switcher.createConfirm")}
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={onCancel}>
        {t("switcher.renameCancel")}
      </Button>
    </div>
  );
}
