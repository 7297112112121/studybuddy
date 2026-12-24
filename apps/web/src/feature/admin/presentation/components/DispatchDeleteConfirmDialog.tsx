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

type DispatchDeleteConfirmDialogProps = {
  open: boolean;
  deleting: boolean;
  error: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export default function DispatchDeleteConfirmDialog({
  open,
  deleting,
  error,
  onConfirm,
  onCancel,
}: DispatchDeleteConfirmDialogProps) {
  const t = useTranslations("admin");

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>{t("dispatch.deleteConfirmTitle")}</AlertDialogTitle>
        <AlertDialogDescription>
          {t("dispatch.deleteConfirmDesc")}
        </AlertDialogDescription>
        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <span aria-hidden>⚠</span>
            <span>{t("dispatch.deleteFailed")}</span>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>{t("panel.cancel")}</AlertDialogCancel>
          <AlertDialogAction disabled={deleting} onClick={onConfirm}>
            {t("panel.delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
