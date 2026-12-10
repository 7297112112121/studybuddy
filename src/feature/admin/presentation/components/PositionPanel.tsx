"use client";

/**
 * 职位管理面板:左清单右表单,形态与模型配置面板同构;字段校验文案就地
 * 呈现(BR-02/BR-03),重名归一输入无效;删除硬删即移出清单,不追溯已
 * 创建的用户级角色(C-03);事件经回调上抛,状态归 admin store。
 */
import { useState } from "react";
import { useTranslations } from "next-intl";

import type { PositionView } from "@/feature/position/validation";
import { POSITION_PROMPT_MAX } from "@/feature/position/validation";
import type { PositionDraft } from "@/feature/admin/domain/position-draft";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";

type PositionPanelProps = {
  positions: PositionView[];
  selectedId: string | null;
  draft: PositionDraft | null;
  saveError: boolean;
  deleting: boolean;
  deleteError: boolean;
  fieldErrors: ReadonlySet<string>;
  loadError: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDraftChange: (draft: PositionDraft) => void;
  onSave: () => void;
  onDiscard: () => void;
  onDelete: () => void;
  onRetry: () => void;
};

export default function PositionPanel(props: PositionPanelProps) {
  const t = useTranslations("admin");
  const selected =
    props.positions.find((item) => item.id === props.selectedId) ?? null;
  const draft = props.draft;
  const isNew = selected === null && props.selectedId !== null;
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const fieldTone = (key: string) =>
    props.fieldErrors.has(key) ? "border-destructive" : "border-input";

  const errorText = (key: string) => t(`pos.error.${key}`);

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden rounded-xl border border-border bg-card">
      <aside className="flex w-[280px] shrink-0 flex-col border-r border-border">
        <div className="p-4">
          <button
            type="button"
            onClick={props.onCreate}
            className="h-10 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
          >
            {t("pos.create")}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto pb-2">
          {props.loadError ? (
            <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
              <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span aria-hidden>⚠</span>
                <span>{t("pos.loadFailed")}</span>
                <button
                  type="button"
                  onClick={props.onRetry}
                  className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 active:scale-95"
                >
                  {t("pos.retry")}
                </button>
              </div>
            </div>
          ) : props.positions.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">
              {t("pos.emptyList")}
            </p>
          ) : (
            props.positions.map((item) => {
              const active = item.id === props.selectedId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => props.onSelect(item.id)}
                  className={`flex w-full flex-col gap-1 border-l-2 px-4 py-2.5 text-left transition-colors ${
                    active
                      ? "border-primary bg-accent"
                      : "border-transparent hover:bg-muted active:bg-accent"
                  }`}
                >
                  <span className="truncate text-sm font-medium">
                    {item.name}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {t("pos.createdAt", { time: item.createdAt })}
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
            {t("pos.emptyDetail")}
          </div>
        ) : (
          <>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
              <div className="flex flex-col gap-1">
                <Label
                  className="text-xs text-muted-foreground"
                  htmlFor="pos-name"
                >
                  {t("pos.name")}
                </Label>
                <input
                  id="pos-name"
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
                  htmlFor="pos-base-prompt"
                >
                  {t("pos.basePrompt")}
                </Label>
                <textarea
                  id="pos-base-prompt"
                  rows={8}
                  maxLength={POSITION_PROMPT_MAX}
                  value={draft.basePrompt}
                  aria-invalid={
                    props.fieldErrors.has("basePrompt") ? true : undefined
                  }
                  onChange={(event) =>
                    props.onDraftChange({
                      ...draft,
                      basePrompt: event.target.value,
                    })
                  }
                  className={`resize-none rounded-lg border bg-muted/60 px-3 py-2 text-sm leading-6 outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("basePrompt")}`}
                />
                <div className="flex h-4 items-center justify-end text-xs text-muted-foreground">
                  {draft.basePrompt.length} / {POSITION_PROMPT_MAX}
                </div>
                {props.fieldErrors.has("basePrompt") && (
                  <p className="text-xs text-destructive">
                    {errorText("basePrompt")}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-2 border-t border-border px-4 py-4">
              {props.saveError && (
                <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  <span aria-hidden>⚠</span>
                  <span>{t("pos.saveFailed")}</span>
                </div>
              )}
              {props.deleteError && (
                <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  <span aria-hidden>⚠</span>
                  <span>{t("pos.deleteFailed")}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={props.onSave}
                  className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
                >
                  {t("pos.save")}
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
                    {t("pos.delete")}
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
                    {t("pos.deleteConfirmTitle")}
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {t("pos.deleteConfirmDesc", { name: draft.name })}
                  </AlertDialogDescription>
                  <AlertDialogFooter>
                    <AlertDialogCancel
                      onClick={() => setConfirmingDelete(false)}
                    >
                      {t("pos.cancel")}
                    </AlertDialogCancel>
                    <AlertDialogAction
                      disabled={props.deleting}
                      onClick={() => {
                        setConfirmingDelete(false);
                        props.onDelete();
                      }}
                    >
                      {t("pos.delete")}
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
