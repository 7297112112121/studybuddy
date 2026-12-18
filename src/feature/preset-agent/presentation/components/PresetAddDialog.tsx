"use client";

/**
 * 预定义 agent 添加弹窗(AXY-50 弹窗形态):侧栏「添加系统预定义 agent」
 * 入口打开,打开即装载;列出全部预定义 agent 及其配置(名称/描述/系统
 * 提示词/对话配置摘要),逐条目确认添加(已添加禁用),失败行内条且弹窗
 * 保持(确认钮为普通 button 防 Radix 自动关弹窗吞失败提示)。事件直转
 * preset store action;添加后经 onAdded 通知消费侧刷新 agent 清单(新实例
 * 入系统预定义分组)。
 */
import { useEffect } from "react";
import { useTranslations } from "next-intl";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { usePresetAgentsStore } from "@/feature/preset-agent/presentation/store";

type PresetAddDialogProps = {
  open: boolean;
  onClose: () => void;
  /** 添加动作完成后通知(成败皆通知):消费侧刷新 agent 清单。 */
  onAdded: () => void;
};

export default function PresetAddDialog({
  open,
  onClose,
  onAdded,
}: PresetAddDialogProps) {
  const t = useTranslations("admin");
  const presets = usePresetAgentsStore((s) => s.presets);
  const loadError = usePresetAgentsStore((s) => s.loadError);
  const addingPresetId = usePresetAgentsStore((s) => s.addingPresetId);
  const addErrorPresetId = usePresetAgentsStore((s) => s.addErrorPresetId);
  const loadPresetAgents = usePresetAgentsStore((s) => s.loadPresetAgents);
  const addPresetInstance = usePresetAgentsStore((s) => s.addPresetInstance);

  // 装载编排内联本件(单消费者不建公共 hooks):弹窗打开即装载
  useEffect(() => {
    if (open) void loadPresetAgents();
  }, [open, loadPresetAgents]);

  return (
    <AlertDialog open={open}>
      <AlertDialogContent className="max-h-[80vh] max-w-lg overflow-y-auto">
        <AlertDialogTitle>{t("preset.configTitle")}</AlertDialogTitle>
        <AlertDialogDescription>
          {t("preset.configDesc")}
        </AlertDialogDescription>
        {loadError ? (
          <div
            className="flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            data-testid="preset-dialog-load-error"
          >
            <span>{t("preset.loadFailed")}</span>
            <button
              type="button"
              onClick={() => void loadPresetAgents()}
              className="rounded-md border border-destructive/50 px-2 py-0.5 font-medium transition-colors hover:bg-destructive/10 active:scale-95"
            >
              {t("preset.retry")}
            </button>
          </div>
        ) : (
          <ul className="space-y-3">
            {/* 逐条目确认添加:确认钮为普通 button,AlertDialogAction 点击
                自动关弹窗会吞失败行内条 */}
            {presets.map((preset) => {
              const adding = addingPresetId === preset.presetId;
              const failed = addErrorPresetId === preset.presetId;
              return (
                <li
                  key={preset.presetId}
                  data-testid={`preset-config-${preset.presetId}`}
                  className="rounded-lg border border-border p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-foreground">
                      {preset.name}
                    </p>
                    {preset.added ? (
                      <span
                        aria-disabled="true"
                        data-testid={`preset-config-added-${preset.presetId}`}
                        className="shrink-0 cursor-not-allowed rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary opacity-40 select-none"
                      >
                        {t("preset.added")}
                      </span>
                    ) : (
                      <button
                        type="button"
                        data-testid={`preset-confirm-add-${preset.presetId}`}
                        disabled={addingPresetId !== null}
                        onClick={() => {
                          void addPresetInstance(preset.presetId).then(() => {
                            // 成败皆通知:消费侧刷新 agent 清单(幂等)
                            onAdded();
                          });
                        }}
                        className="shrink-0 rounded-lg border border-primary/50 bg-transparent px-2.5 py-1 text-[11px] font-medium text-primary transition-colors hover:bg-primary/10 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {adding ? t("preset.adding") : t("preset.confirmAdd")}
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {preset.description}
                  </p>
                  {preset.systemPrompt ? (
                    <pre
                      title={preset.systemPrompt}
                      data-testid={`preset-config-prompt-${preset.presetId}`}
                      className="mt-2 line-clamp-4 overflow-hidden rounded-md border border-border bg-muted/40 p-2 font-sans text-[11px] leading-4 whitespace-pre-wrap text-muted-foreground"
                    >
                      {preset.systemPrompt}
                    </pre>
                  ) : null}
                  <p
                    data-testid={`preset-config-chat-${preset.presetId}`}
                    className="mt-2 text-[11px] text-muted-foreground"
                  >
                    {preset.chatConfig
                      ? t("preset.chatConfigCustom")
                      : t("preset.chatConfigDefault")}
                  </p>
                  {failed && (
                    <p
                      role="alert"
                      data-testid={`preset-add-error-${preset.presetId}`}
                      className="mt-2 rounded-lg border border-destructive/40 bg-destructive/10 px-2 py-1.5 text-[11px] text-destructive"
                    >
                      {t("preset.addFailed")}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onClose}>
            {t("preset.close")}
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
