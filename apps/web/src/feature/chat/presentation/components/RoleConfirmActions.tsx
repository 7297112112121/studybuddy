"use client";

import { Loader2 } from "lucide-react";

type RoleConfirmActionsProps = {
  destructive: boolean;
  controlsDisabled: boolean;
  submitting: boolean;
  confirmText: string;
  cancelText: string;
  onConfirm?: () => void;
  onCancel?: () => void;
};

/** 动作行:次按钮居左、主按钮居右;提交中禁点并旋转图标。 */
export default function RoleConfirmActions({
  destructive,
  controlsDisabled,
  submitting,
  confirmText,
  cancelText,
  onConfirm,
  onCancel,
}: RoleConfirmActionsProps) {
  return (
    <div className="flex items-center justify-between gap-2 pt-1">
      <button
        type="button"
        onClick={onCancel}
        disabled={submitting}
        className="h-9 cursor-pointer rounded-lg border border-border px-4 text-sm text-foreground transition-all duration-150 hover:bg-accent active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40"
      >
        {cancelText}
      </button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={controlsDisabled}
        className={`flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-medium text-primary-foreground transition-all duration-150 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40 ${
          destructive
            ? "bg-destructive hover:bg-destructive/90"
            : "bg-primary hover:bg-primary/90"
        }`}
      >
        {submitting && (
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
        )}
        {confirmText}
      </button>
    </div>
  );
}
