"use client";

/**
 * 批改业务绑定区段(AXY-51 骨架):绑定状态展示(未绑定/当前绑定/已失效
 * 标记)、已发布可选清单、确认弹窗(BR-06 首次绑定与切换同式)、空态与
 * 失败条。骨架=结构与状态接线,视觉细节与装载编排归实现首波(R-17);
 * store 为自带切片,不经 barrel 直连域内路径(server 导出隔离纪律)。
 */
import { useEffect, useState } from "react";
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
import { useGradingBindingStore } from "@/feature/agent-publish/presentation/store";

export default function GradingBindingSection() {
  const t = useTranslations("admin.gradingBinding");
  const binding = useGradingBindingStore((s) => s.binding);
  const options = useGradingBindingStore((s) => s.options);
  const loadError = useGradingBindingStore((s) => s.loadError);
  const saving = useGradingBindingStore((s) => s.saving);
  const saveError = useGradingBindingStore((s) => s.saveError);
  const loadGradingBinding = useGradingBindingStore(
    (s) => s.loadGradingBinding,
  );
  const setGradingBinding = useGradingBindingStore((s) => s.setGradingBinding);
  // 确认弹窗承载的待绑定 agent id(null 即弹窗关,BR-06)
  const [pendingId, setPendingId] = useState<string | null>(null);

  // 装载编排(同 PresetAgentSection 先例):挂载即装载,失败条承载重试
  useEffect(() => {
    void loadGradingBinding();
  }, [loadGradingBinding]);

  return (
    <div
      className="border-b border-border px-3 py-3"
      data-testid="grading-binding-section"
    >
      <h3 className="text-sm font-semibold">{t("sectionTitle")}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{t("sectionDesc")}</p>
      {loadError ? (
        <div
          role="alert"
          data-testid="grading-binding-load-error"
          className="mt-2 flex items-center gap-2"
        >
          <span className="text-xs text-destructive">{t("loadFailed")}</span>
          <button
            type="button"
            onClick={() => void loadGradingBinding()}
            className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive"
          >
            {t("retry")}
          </button>
        </div>
      ) : null}
      {!loadError && binding === null ? (
        <p
          className="mt-2 text-xs text-muted-foreground"
          data-testid="grading-binding-idle"
        >
          {t("idle")}
        </p>
      ) : null}
      {binding?.state === "unbound" ? (
        <p
          className="mt-2 text-xs text-muted-foreground"
          data-testid="grading-binding-unbound"
        >
          {t("unbound")}
        </p>
      ) : null}
      {binding?.state === "invalid" ? (
        <p className="mt-2 text-xs" data-testid="grading-binding-invalid">
          {t("currentLabel")}: {binding.agentName ?? t("agentMissing")}{" "}
          <span
            data-testid="grading-binding-invalid-badge"
            className="rounded border border-destructive/40 bg-destructive/10 px-1 text-destructive"
          >
            {t("invalidBadge")}
          </span>
        </p>
      ) : null}
      {binding?.state === "bound" ? (
        <p className="mt-2 text-xs" data-testid="grading-binding-bound">
          {t("currentLabel")}: {binding.agentName}
        </p>
      ) : null}
      {saveError ? (
        <p
          role="alert"
          className="mt-2 text-xs text-destructive"
          data-testid="grading-binding-save-error"
        >
          {t("saveFailed")}
        </p>
      ) : null}
      {binding !== null && options.length === 0 ? (
        <p
          role="status"
          className="mt-2 text-xs text-muted-foreground"
          data-testid="grading-binding-empty"
        >
          {t("empty")}
        </p>
      ) : null}
      {options.length > 0 ? (
        <ul className="mt-2 space-y-1" data-testid="grading-binding-options">
          {options.map((option) => (
            <li key={option.agentId}>
              <button
                type="button"
                disabled={saving}
                data-testid={`grading-binding-option-${option.agentId}`}
                onClick={() => setPendingId(option.agentId)}
                className="w-full rounded-md border border-border px-2 py-1 text-left text-xs transition-colors hover:bg-accent"
              >
                {option.agentName}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <AlertDialog open={pendingId !== null}>
        <AlertDialogContent>
          <AlertDialogTitle>{t("confirmTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("confirmDesc")}</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingId(null)}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              data-testid="grading-binding-confirm"
              disabled={saving}
              onClick={() => {
                if (pendingId !== null) {
                  void setGradingBinding(pendingId);
                }
                setPendingId(null);
              }}
            >
              {t("confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
