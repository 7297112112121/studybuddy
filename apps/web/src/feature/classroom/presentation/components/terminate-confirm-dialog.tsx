"use client";

/**
 * 终止处置确认弹窗:切换代码份/离开页面对进行中交互运行的终止提醒;确认
 * 终止并继续,取消停留不离开。
 */
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useTranslations } from "next-intl";

interface TerminateConfirmDialogProps {
  /** 弹窗开启:存在进行中交互运行为真。 */
  open: boolean;
  /** 确认终止:落已终止记录后继续离开。 */
  onConfirm: () => void;
  /** 取消:停留不离开。 */
  onCancel: () => void;
}

export function TerminateConfirmDialog({
  open,
  onConfirm,
  onCancel,
}: TerminateConfirmDialogProps) {
  const t = useTranslations("classroom.terminateDialog");

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onCancel();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("description")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="terminate-cancel">
            {t("cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            data-testid="terminate-confirm"
            onClick={onConfirm}
          >
            {t("confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
