"use client";

/**
 * 联网搜索密钥配置区(AXY-58 骨架):纯展示,内容全来自 props;密码
 * 输入只写不读(不回显旧密钥),保存中禁用防双发,错误态以警示文案
 * 呈现(role=alert)。
 */
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export type ToolCredentialFieldsProps = {
  hasCredential: boolean;
  apiKey: string;
  fieldErrors: ReadonlySet<string>;
  saving: boolean;
  saveError: boolean;
  onApiKeyChange: (value: string) => void;
  onSave: () => void;
};

export default function ToolCredentialFields({
  hasCredential,
  apiKey,
  fieldErrors,
  saving,
  saveError,
  onApiKeyChange,
  onSave,
}: ToolCredentialFieldsProps) {
  const t = useTranslations("admin");
  const hasFieldError = fieldErrors.has("apiKey");

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Label
          className="text-xs text-muted-foreground"
          htmlFor="tool-credential-api-key"
        >
          {t("tools.credentialLabel")}
        </Label>
        <span
          className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
            hasCredential
              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "bg-muted text-muted-foreground"
          }`}
        >
          {hasCredential
            ? t("tools.credentialConfigured")
            : t("tools.credentialNotConfigured")}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <input
          id="tool-credential-api-key"
          type="password"
          value={apiKey}
          placeholder={
            hasCredential
              ? t("tools.credentialPlaceholderReplace")
              : t("tools.credentialPlaceholderNew")
          }
          aria-invalid={hasFieldError ? true : undefined}
          onChange={(event) => onApiKeyChange(event.target.value)}
          className={`h-10 min-w-0 flex-1 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${
            hasFieldError ? "border-destructive" : "border-input"
          }`}
        />
        <Button
          type="button"
          size="lg"
          disabled={saving}
          onClick={onSave}
          className="h-10 shrink-0 active:scale-95"
        >
          {saving ? t("tools.credentialSaving") : t("tools.credentialSave")}
        </Button>
      </div>
      {hasFieldError && (
        <p className="text-xs text-destructive">{t("tools.error.apiKey")}</p>
      )}
      {saveError && (
        <p role="alert" className="text-xs text-destructive">
          {t("tools.credentialSaveFailed")}
        </p>
      )}
    </section>
  );
}
