"use client";

/**
 * 模型配置面板(受控纯展示):左侧清单 + 右侧表单(名称/类型/模型名/
 * API Key/Base URL);apiKey 只写不读(编辑回显恒空,留空提交 = 保留旧值),
 * 删除经确认层,被绑定阻止呈专用提示;本件不持业务状态。
 */
import { useState } from "react";
import { useTranslations } from "next-intl";

import type { ModelConfigView } from "@/feature/model-config/validation";
import type { CredentialTypeItem } from "@/share/ai/agent-client";
import type { ModelConfigDraft } from "@/feature/model-config/domain/model-config-draft";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type ModelConfigPanelProps = {
  configs: ModelConfigView[];
  /** 官方凭据类型注册表(类型下拉源)。 */
  credentialTypes: CredentialTypeItem[];
  selectedId: string | null;
  draft: ModelConfigDraft | null;
  saveError: boolean;
  deleting: boolean;
  deleteError: boolean;
  deleteBlocked: boolean;
  fieldErrors: ReadonlySet<string>;
  loadError: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDraftChange: (draft: ModelConfigDraft) => void;
  onSave: () => void;
  onDiscard: () => void;
  onDelete: () => void;
  onRetry: () => void;
};

export default function ModelConfigPanel(props: ModelConfigPanelProps) {
  const t = useTranslations("admin");
  const selected =
    props.configs.find((item) => item.id === props.selectedId) ?? null;
  const draft = props.draft;
  const isNew = selected === null && props.selectedId !== null;
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const fieldTone = (key: string) =>
    props.fieldErrors.has(key) ? "border-destructive" : "border-input";

  const errorText = (key: string) => t(`mc.error.${key}`);

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden rounded-xl border border-border bg-card">
      <aside className="flex w-[280px] shrink-0 flex-col border-r border-border">
        <div className="p-4">
          <button
            type="button"
            onClick={props.onCreate}
            className="h-10 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
          >
            {t("mc.create")}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto pb-2">
          {props.loadError ? (
            <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
              <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span aria-hidden>⚠</span>
                <span>{t("mc.loadFailed")}</span>
                <button
                  type="button"
                  onClick={props.onRetry}
                  className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 active:scale-95"
                >
                  {t("mc.retry")}
                </button>
              </div>
            </div>
          ) : props.configs.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">
              {t("mc.emptyList")}
            </p>
          ) : (
            props.configs.map((config) => {
              const active = config.id === props.selectedId;
              return (
                <button
                  key={config.id}
                  type="button"
                  onClick={() => props.onSelect(config.id)}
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
      <section className="flex min-w-0 flex-1 flex-col">
        {draft == null ? (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            {t("mc.emptyDetail")}
          </div>
        ) : (
          <>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
              <div className="flex flex-col gap-1">
                <Label
                  className="text-xs text-muted-foreground"
                  htmlFor="mc-name"
                >
                  {t("mc.name")}
                </Label>
                <input
                  id="mc-name"
                  value={draft.name}
                  aria-invalid={
                    props.fieldErrors.has("name") ? true : undefined
                  }
                  onChange={(event) =>
                    props.onDraftChange({
                      ...draft,
                      name: event.target.value,
                    })
                  }
                  className={`h-10 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("name")}`}
                />
                {props.fieldErrors.has("name") && (
                  <p className="text-xs text-destructive">
                    {errorText("name")}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <Label
                  className="text-xs text-muted-foreground"
                  htmlFor="mc-provider-type"
                >
                  {t("mc.providerType")}
                </Label>
                <select
                  id="mc-provider-type"
                  value={draft.providerType}
                  aria-invalid={
                    props.fieldErrors.has("providerType") ? true : undefined
                  }
                  onChange={(event) =>
                    props.onDraftChange({
                      ...draft,
                      providerType: event.target.value,
                    })
                  }
                  className={`h-10 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("providerType")}`}
                >
                  <option value="">{t("mc.providerTypeDefault")}</option>
                  {props.credentialTypes.map((type) => (
                    <option key={type.type} value={type.type}>
                      {type.title}
                    </option>
                  ))}
                </select>
                {props.fieldErrors.has("providerType") && (
                  <p className="text-xs text-destructive">
                    {errorText("providerType")}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <Label
                  className="text-xs text-muted-foreground"
                  htmlFor="mc-model"
                >
                  {t("mc.model")}
                </Label>
                <input
                  id="mc-model"
                  value={draft.model}
                  aria-invalid={
                    props.fieldErrors.has("model") ? true : undefined
                  }
                  onChange={(event) =>
                    props.onDraftChange({
                      ...draft,
                      model: event.target.value,
                    })
                  }
                  className={`h-10 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("model")}`}
                />
                {props.fieldErrors.has("model") && (
                  <p className="text-xs text-destructive">
                    {errorText("model")}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <Label
                  className="text-xs text-muted-foreground"
                  htmlFor="mc-api-key"
                >
                  {t("mc.apiKey")}
                </Label>
                <input
                  id="mc-api-key"
                  type="password"
                  value={draft.apiKey}
                  placeholder={isNew ? undefined : t("mc.apiKeyPlaceholder")}
                  aria-invalid={
                    props.fieldErrors.has("apiKey") ? true : undefined
                  }
                  onChange={(event) =>
                    props.onDraftChange({
                      ...draft,
                      apiKey: event.target.value,
                    })
                  }
                  className={`h-10 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("apiKey")}`}
                />
                {props.fieldErrors.has("apiKey") && (
                  <p className="text-xs text-destructive">
                    {errorText("apiKey")}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <Label
                  className="text-xs text-muted-foreground"
                  htmlFor="mc-base-url"
                >
                  {t("mc.baseUrl")}
                </Label>
                <input
                  id="mc-base-url"
                  value={draft.baseUrl}
                  onChange={(event) =>
                    props.onDraftChange({
                      ...draft,
                      baseUrl: event.target.value,
                    })
                  }
                  className="h-10 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>
            <div className="flex flex-col gap-2 border-t border-border px-4 py-4">
              {props.deleteBlocked && (
                <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
                  <span aria-hidden>⚠</span>
                  <span>{t("mc.deleteBlocked")}</span>
                </div>
              )}
              {props.saveError && (
                <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  <span aria-hidden>⚠</span>
                  <span>{t("mc.saveFailed")}</span>
                </div>
              )}
              {props.deleteError && !props.deleteBlocked && (
                <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  <span aria-hidden>⚠</span>
                  <span>{t("mc.deleteFailed")}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={props.onSave}
                  className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
                >
                  {t("mc.save")}
                </button>
                <button
                  type="button"
                  onClick={props.onDiscard}
                  className="h-9 rounded-lg border border-border px-4 text-sm text-muted-foreground transition-colors hover:bg-muted active:bg-accent"
                >
                  {t("panel.discard")}
                </button>
                {!isNew && (
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    className="h-9 rounded-lg border border-destructive/50 px-4 text-sm text-destructive transition-colors hover:bg-destructive/10 active:bg-destructive/15"
                  >
                    {t("mc.delete")}
                  </button>
                )}
              </div>
              <AlertDialog
                open={confirmingDelete}
                onOpenChange={(nextOpen) =>
                  !nextOpen && setConfirmingDelete(false)
                }
              >
                <AlertDialogContent>
                  <AlertDialogTitle>
                    {t("mc.deleteConfirmTitle")}
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {t("mc.deleteConfirmDesc", { name: draft.name })}
                  </AlertDialogDescription>
                  <AlertDialogFooter>
                    <AlertDialogCancel
                      onClick={() => setConfirmingDelete(false)}
                    >
                      {t("mc.cancel")}
                    </AlertDialogCancel>
                    <AlertDialogAction
                      disabled={props.deleting}
                      onClick={() => {
                        setConfirmingDelete(false);
                        props.onDelete();
                      }}
                    >
                      {t("mc.delete")}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
