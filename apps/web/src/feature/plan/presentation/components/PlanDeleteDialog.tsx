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

type PlanDeleteDialogProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

export default function PlanDeleteDialog({
  open,
  onClose,
  onConfirm,
}: PlanDeleteDialogProps) {
  const t = useTranslations("plan");

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>{t("switcher.deleteTitle")}</AlertDialogTitle>
        <AlertDialogDescription>
          {t("switcher.deleteBody")}
        </AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onClose}>
            {t("switcher.renameCancel")}
          </AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>
            {t("switcher.deleteConfirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
