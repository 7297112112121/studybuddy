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

type DispatchToggleConfirmDialogProps = {
  pendingEnabled: boolean | null;
  toggling: boolean;
  error: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export default function DispatchToggleConfirmDialog({
  pendingEnabled,
  toggling,
  error,
  onConfirm,
  onCancel,
}: DispatchToggleConfirmDialogProps) {
  const t = useTranslations("admin");

  return (
    <AlertDialog
      open={pendingEnabled !== null}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>
          {pendingEnabled
            ? t("dispatch.toggleConfirmTitleOn")
            : t("dispatch.toggleConfirmTitleOff")}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {pendingEnabled
            ? t("dispatch.toggleConfirmDescOn")
            : t("dispatch.toggleConfirmDescOff")}
        </AlertDialogDescription>
        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <span aria-hidden>⚠</span>
            <span>{t("dispatch.toggleFailed")}</span>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>{t("panel.cancel")}</AlertDialogCancel>
          <AlertDialogAction disabled={toggling} onClick={onConfirm}>
            {pendingEnabled
              ? t("dispatch.toggleSubmitOn")
              : t("dispatch.toggleSubmitOff")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
