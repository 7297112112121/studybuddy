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

import PresetConfigItem from "./PresetConfigItem";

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
            {presets.map((preset) => (
              <PresetConfigItem
                key={preset.presetId}
                preset={preset}
                adding={addingPresetId === preset.presetId}
                disabled={addingPresetId !== null}
                failed={addErrorPresetId === preset.presetId}
                onConfirm={() => {
                  void addPresetInstance(preset.presetId).then(() => {
                    // 成败皆通知:消费侧刷新 agent 清单(幂等)
                    onAdded();
                  });
                }}
              />
            ))}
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
