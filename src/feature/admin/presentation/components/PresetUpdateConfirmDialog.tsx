"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/**
 * 系统预定义配置更新确认弹窗(AXY-66):固定警示文案、确定/取消、在途
 * 禁点与失败条留弹窗。
 */
export type PresetUpdateConfirmDialogProps = {
  open: boolean;
  updating: boolean;
  error: "modelMissing" | "failed" | null;
  onConfirm: () => void;
  onCancel: () => void;
};

export default function PresetUpdateConfirmDialog({
  open,
  updating,
  error,
  onConfirm,
  onCancel,
}: PresetUpdateConfirmDialogProps) {
  const t = useTranslations("admin");

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>{t("preset.updateConfirmTitle")}</AlertDialogTitle>
        <AlertDialogDescription>
          {t("preset.updateConfirmDesc")}
        </AlertDialogDescription>
        {error !== null && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <span aria-hidden>⚠</span>
            <span>
              {error === "modelMissing"
                ? t("config.error.modelConfig")
                : t("preset.updateFailed")}
            </span>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>{t("panel.cancel")}</AlertDialogCancel>
          {/* 普通 button 避开 AlertDialogAction 点击即关窗吞失败态 */}
          <Button type="button" disabled={updating} onClick={onConfirm}>
            {t("preset.updateConfirmOk")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
