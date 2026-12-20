"use client";

import { useTranslations } from "next-intl";

import { Label } from "@/components/ui/label";
import type { AgentContextConfigView } from "@/feature/admin/validation";
import {
  CONTEXT_BUFFER_RATIO_MAX,
  CONTEXT_RESERVE_RATIO_MAX,
  CONTEXT_TRIGGER_RATIO_MAX,
} from "@/feature/admin/validation";

type AgentDangerousRatioFieldsProps = {
  context: AgentContextConfigView;
  fieldErrors: ReadonlySet<string>;
  disabled: boolean;
  onChangeContext: (patch: Partial<AgentContextConfigView>) => void;
};

/** 压缩三比例字段元数据:界限与开闭区间随框架 pydantic 约束。 */
const RATIO_FIELDS = [
  { key: "triggerRatio", max: CONTEXT_TRIGGER_RATIO_MAX, minExclusive: true },
  { key: "reserveRatio", max: CONTEXT_RESERVE_RATIO_MAX, minExclusive: true },
  {
    key: "contextBufferRatio",
    max: CONTEXT_BUFFER_RATIO_MAX,
    minExclusive: false,
  },
] as const;

export default function AgentDangerousRatioFields({
  context,
  fieldErrors,
  disabled,
  onChangeContext,
}: AgentDangerousRatioFieldsProps) {
  const t = useTranslations("admin");

  return (
    <>
      {RATIO_FIELDS.map((field) => (
        <div key={field.key} className="flex flex-col gap-1">
          <Label className="text-xs text-muted-foreground" htmlFor={field.key}>
            {t(`config.field.${field.key}`)}
          </Label>
          <input
            id={field.key}
            type="number"
            step="0.05"
            value={context[field.key]}
            disabled={disabled}
            aria-invalid={fieldErrors.has(field.key) ? true : undefined}
            onChange={(event) => {
              const value = Number(event.target.value);
              if (Number.isFinite(value)) {
                onChangeContext({
                  [field.key]: value,
                } as Partial<AgentContextConfigView>);
              }
            }}
            className="h-9 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
          />
          <p className="text-[11px] text-muted-foreground">
            {field.minExclusive
              ? t("config.error.ratioRangeOpen", { max: field.max })
              : t("config.error.ratioRange", { max: field.max })}
          </p>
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
