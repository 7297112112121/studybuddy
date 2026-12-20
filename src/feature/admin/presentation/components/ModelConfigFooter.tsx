"use client";

import { useTranslations } from "next-intl";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type ModelConfigFooterProps = {
  isNew: boolean;
  draftName: string;
  saveError: boolean;
  deleting: boolean;
  deleteError: boolean;
  deleteBlocked: boolean;
  confirmingDelete: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
};

export default function ModelConfigFooter({
  isNew,
  draftName,
  saveError,
  deleting,
  deleteError,
  deleteBlocked,
  confirmingDelete,
  onSave,
  onDiscard,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}: ModelConfigFooterProps) {
  const t = useTranslations("admin");

  return (
    <div className="flex flex-col gap-2 border-t border-border px-4 py-4">
      {deleteBlocked && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
          <span aria-hidden>⚠</span>
          <span>{t("mc.deleteBlocked")}</span>
        </div>
      )}
      {saveError && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <span aria-hidden>⚠</span>
          <span>{t("mc.saveFailed")}</span>
        </div>
      )}
      {deleteError && !deleteBlocked && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <span aria-hidden>⚠</span>
          <span>{t("mc.deleteFailed")}</span>
        </div>
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onSave}
          className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
        >
          {t("mc.save")}
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className="h-9 rounded-lg border border-border px-4 text-sm text-muted-foreground transition-colors hover:bg-muted active:bg-accent"
        >
          {t("panel.discard")}
        </button>
        {!isNew && (
          <button
            type="button"
            onClick={onRequestDelete}
            className="h-9 rounded-lg border border-destructive/50 px-4 text-sm text-destructive transition-colors hover:bg-destructive/10 active:bg-destructive/15"
          >
            {t("mc.delete")}
          </button>
        )}
      </div>
      <AlertDialog
        open={confirmingDelete}
        onOpenChange={(nextOpen) => !nextOpen && onCancelDelete()}
      >
        <AlertDialogContent>
          <AlertDialogTitle>{t("mc.deleteConfirmTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("mc.deleteConfirmDesc", { name: draftName })}
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={onCancelDelete}>
              {t("mc.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction disabled={deleting} onClick={onConfirmDelete}>
              {t("mc.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
