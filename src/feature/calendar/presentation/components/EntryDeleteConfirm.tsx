"use client";

/**
 * 条目删除确认层（纯展示）：条目行与周视图编辑卡共用的二次确认排版，
 * 开合与删除提交由调用方持有的删除确认链（useEntryDeleteConfirm）承接；
 * 确认层无额外输入。
 */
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

type EntryDeleteConfirmProps = {
  open: boolean;
  /** 待删条目标题，呈现在确认层描述行。 */
  title: string;
  /** 补充提示（课程删除提示全部周次；缺省不渲染，普通条目文案不变）。 */
  hint?: string;
  /** 删除提交中：禁用确认钮，防确认框双击双发。 */
  isPending?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export default function EntryDeleteConfirm({
  open,
  title,
  hint,
  isPending = false,
  onCancel,
  onConfirm,
}: EntryDeleteConfirmProps) {
  const t = useTranslations("calendar");

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => !nextOpen && onCancel()}
    >
      <AlertDialogContent>
        <AlertDialogTitle>{t("entry.confirmTitle")}</AlertDialogTitle>
        <AlertDialogDescription>{title}</AlertDialogDescription>
        {hint !== undefined && (
          <AlertDialogDescription>{hint}</AlertDialogDescription>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel}>
            {t("entry.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} disabled={isPending}>
            {t("entry.delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
