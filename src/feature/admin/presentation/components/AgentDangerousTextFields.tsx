"use client";

import { useTranslations } from "next-intl";

import { Label } from "@/components/ui/label";
import type { AgentContextConfigView } from "@/feature/admin/validation";

type AgentDangerousTextFieldsProps = {
  context: AgentContextConfigView;
  fieldErrors: ReadonlySet<string>;
  disabled: boolean;
  onChangeContext: (patch: Partial<AgentContextConfigView>) => void;
};

const TEXTAREA_FIELDS = [
  { key: "compressionPrompt", rows: 8 },
  { key: "summaryTemplate", rows: 8 },
] as const;

export default function AgentDangerousTextFields({
  context,
  fieldErrors,
  disabled,
  onChangeContext,
}: AgentDangerousTextFieldsProps) {
  const t = useTranslations("admin");

  return (
    <>
      {TEXTAREA_FIELDS.map((field) => (
        <div key={field.key} className="flex flex-col gap-1">
          <Label className="text-xs text-muted-foreground" htmlFor={field.key}>
            {t(`config.field.${field.key}`)}
          </Label>
          <textarea
            id={field.key}
            rows={field.rows}
            value={context[field.key]}
            disabled={disabled}
            onChange={(event) =>
              onChangeContext({
                [field.key]: event.target.value,
              } as Partial<AgentContextConfigView>)
            }
            className="resize-y rounded-lg border border-input bg-muted/60 p-3 font-mono text-xs leading-5 outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
          />
        </div>
      ))}
      <div className="flex flex-col gap-1">
        <Label
          className="text-xs text-muted-foreground"
          htmlFor="summary-schema"
        >
          {t("config.field.summarySchema")}
        </Label>
        <textarea
          id="summary-schema"
          rows={8}
          value={JSON.stringify(context.summarySchema, null, 2)}
          disabled={disabled}
          aria-invalid={fieldErrors.has("summarySchema") ? true : undefined}
          onChange={(event) => {
            try {
              onChangeContext({
                summarySchema: JSON.parse(event.target.value),
              });
            } catch {
              // 解析失败暂不写回草稿,保存时以字段错误拦截
            }
          }}
          className="resize-y rounded-lg border border-input bg-muted/60 p-3 font-mono text-xs leading-5 outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
        />
        {fieldErrors.has("summarySchema") && (
          <p className="text-xs text-destructive">
            {t("config.error.summarySchema")}
          </p>
        )}
      </div>
    </>
  );
}
