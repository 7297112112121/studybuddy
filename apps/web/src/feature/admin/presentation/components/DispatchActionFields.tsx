"use client";

import { useTranslations } from "next-intl";

import type { DispatchActionType } from "@/feature/dispatch/validation";
import { DISPATCH_ACTION_TYPES } from "@/feature/dispatch/validation";

type DispatchActionFieldsProps = {
  actionType: DispatchActionType;
  contentText: string;
  onActionTypeChange: (actionType: DispatchActionType) => void;
  onContentTextChange: (contentText: string) => void;
};

export default function DispatchActionFields({
  actionType,
  contentText,
  onActionTypeChange,
  onContentTextChange,
}: DispatchActionFieldsProps) {
  const t = useTranslations("admin");

  return (
    <>
      <div className="flex flex-col gap-1">
        <label
          className="text-xs text-muted-foreground"
          htmlFor="dispatch-action"
        >
          {t("dispatch.actionLabel")}
        </label>
        <select
          id="dispatch-action"
          value={actionType}
          onChange={(event) =>
            onActionTypeChange(event.target.value as DispatchActionType)
          }
          className="h-9 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
        >
          {DISPATCH_ACTION_TYPES.map((value) => (
            <option key={value} value={value}>
              {t(`dispatch.action.${value}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label
          className="text-xs text-muted-foreground"
          htmlFor="dispatch-content"
        >
          {t("dispatch.contentLabel")}
        </label>
        <textarea
          id="dispatch-content"
          rows={3}
          maxLength={2000}
          value={contentText}
          onChange={(event) => onContentTextChange(event.target.value)}
          placeholder={t("dispatch.contentPlaceholder")}
          className="resize-y rounded-lg border border-input bg-muted/60 p-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
    </>
  );
}
