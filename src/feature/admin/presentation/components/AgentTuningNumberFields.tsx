"use client";

import { useTranslations } from "next-intl";

import type {
  AdminAgentView,
  AgentChatConfigView,
  AgentContextConfigView,
} from "@/feature/admin/validation";
import { Label } from "@/components/ui/label";

type AgentTuningNumberFieldsProps = {
  draft: AdminAgentView;
  chat: AgentChatConfigView;
  modifiedFields: ReadonlySet<string>;
  fieldErrors: ReadonlySet<string>;
  disabled: boolean;
  presetLock: boolean;
  onDraftChange: (draft: AdminAgentView) => void;
};

/** 调优区数值字段元数据:maxIters/宽限迭代归 reactConfig,其余归
 *  contextConfig,取值与提交按组分派。 */
const NORMAL_NUMBER_FIELDS = [
  { key: "maxIters", group: "react", id: "max-iters" },
  { key: "structuredOutputGraceIters", group: "react", id: "grace-iters" },
  { key: "toolResultLimit", group: "context", id: "tool-result-limit" },
  { key: "maxImageNum", group: "context", id: "max-image-num" },
] as const;

export default function AgentTuningNumberFields({
  draft,
  chat,
  modifiedFields,
  fieldErrors,
  disabled,
  presetLock,
  onDraftChange,
}: AgentTuningNumberFieldsProps) {
  const t = useTranslations("admin");
  const contextChanged = (key: string) => modifiedFields.has(key);
  const patchContext = (patch: Partial<AgentContextConfigView>) =>
    onDraftChange({
      ...draft,
      chatConfig: {
        ...chat,
        contextConfig: { ...chat.contextConfig, ...patch },
      },
    });

  return (
    <>
      {NORMAL_NUMBER_FIELDS.map((field) => (
        <div key={field.key} className="flex flex-col gap-1">
          <Label className="text-xs text-muted-foreground" htmlFor={field.id}>
            {t(`config.field.${field.key}`)}
          </Label>
          <input
            id={field.id}
            type="number"
            value={
              field.group === "react"
                ? chat.reactConfig[field.key]
                : chat.contextConfig[field.key]
            }
            disabled={disabled || presetLock}
            aria-invalid={fieldErrors.has(field.key) ? true : undefined}
            onChange={(event) => {
              const value = Number(event.target.value);
              if (!Number.isFinite(value)) return;
              if (field.group === "react") {
                onDraftChange({
                  ...draft,
                  chatConfig: {
                    ...chat,
                    reactConfig: {
                      ...chat.reactConfig,
                      [field.key]: value,
                    },
                  },
                });
              } else {
                patchContext({
                  [field.key]: value,
                } as Partial<AgentContextConfigView>);
              }
            }}
            className={`h-9 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 ${contextChanged(field.key) ? "border-primary" : "border-input"}`}
          />
          {fieldErrors.has(field.key) && (
            <p className="text-xs text-destructive">
              {t(`config.error.${field.key}`)}
            </p>
          )}
        </div>
      ))}
    </>
  );
}
