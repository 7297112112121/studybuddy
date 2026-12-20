"use client";

import { AlertCircle } from "lucide-react";

/** 错误文案位:淡入上浮浮现(200ms ease-out),警示图标与文字同步呈现。 */
export default function RoleConfirmFieldError({
  message,
}: {
  message: string;
}) {
  return (
    <p className="flex items-center gap-1 text-xs text-destructive animate-in fade-in slide-in-from-bottom-1 duration-200 ease-out">
      <AlertCircle className="size-3 shrink-0" aria-hidden />
      <span>{message}</span>
    </p>
  );
}
