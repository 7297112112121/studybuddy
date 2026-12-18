"use client";

/**
 * 预定义 agent 区段(AXY-50):AgentManagerPanel 侧栏内嵌区段——清单行式
 * 列表(名称+说明+添加钮)、已添加禁用态、装载失败重试与空态(BR-06)。
 * 卡片「添加」为弹窗入口:确认弹窗列出全部预定义 agent 及其配置(名称/
 * 描述/系统提示词/对话配置摘要),逐条目确认添加(已添加禁用),确认走
 * store addPresetInstance。呈现壳订阅 preset store,事件直转 action;组件
 * 蓝本 studybuddyui/components/preset-agent-section/。
 */
import { useEffect, useState } from "react";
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

export default function PresetAgentSection() {
  const t = useTranslations("admin");
  const presets = usePresetAgentsStore((s) => s.presets);
  const loadError = usePresetAgentsStore((s) => s.loadError);
  const addingPresetId = usePresetAgentsStore((s) => s.addingPresetId);
  const addErrorPresetId = usePresetAgentsStore((s) => s.addErrorPresetId);
  const loadPresetAgents = usePresetAgentsStore((s) => s.loadPresetAgents);
  const addPresetInstance = usePresetAgentsStore((s) => s.addPresetInstance);
  // 配置确认弹窗开合态(卡片添加钮仅开弹窗,添加动作收口到弹窗内条目)
  const [configOpen, setConfigOpen] = useState(false);

  // 区段唯一消费方,装载 effect 内联本件(单消费者不建公共 hooks)
  useEffect(() => {
    void loadPresetAgents();
  }, [loadPresetAgents]);

  return (
    <div className="border-t border-border px-3 py-3">
      {loadError ? (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <span>{t("preset.loadFailed")}</span>
          <button
            type="button"
            onClick={() => void loadPresetAgents()}
            className="rounded-md border border-destructive/50 px-2 py-0.5 font-medium transition-colors hover:bg-destructive/10 active:scale-95"
          >
            {t("preset.retry")}
          </button>
        </div>
      ) : presets.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed border-border bg-muted/40 px-3 py-4 text-center text-[11px] text-muted-foreground">
          {t("preset.empty")}
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {presets.map((preset) => {
            const adding = addingPresetId === preset.presetId;
            const failed = addErrorPresetId === preset.presetId;
            return (
              <li
                key={preset.presetId}
                className="rounded-lg border border-border bg-card px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-foreground">
                      {preset.name}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-muted-foreground">
                      {preset.description}
                    </p>
                  </div>
                  {preset.added ? (
                    <span
                      aria-disabled="true"
                      className="shrink-0 cursor-not-allowed rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary opacity-40 select-none"
                    >
                      {t("preset.added")}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={addingPresetId !== null}
                      onClick={() => setConfigOpen(true)}
                      data-testid={`preset-add-${preset.presetId}`}
                      className="shrink-0 rounded-lg border border-primary/50 px-2.5 py-1 text-[11px] font-medium text-primary transition-colors hover:bg-primary/10 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {adding ? t("preset.adding") : t("preset.add")}
                    </button>
                  )}
                </div>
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
      <AlertDialog open={configOpen}>
        <AlertDialogContent className="max-h-[80vh] max-w-lg overflow-y-auto">
          <AlertDialogTitle>{t("preset.configTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("preset.configDesc")}
          </AlertDialogDescription>
          <ul className="space-y-3">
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
                        className="shrink-0 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary opacity-40 select-none"
                      >
                        {t("preset.added")}
                      </span>
                    ) : (
                      <button
                        type="button"
                        data-testid={`preset-confirm-add-${preset.presetId}`}
                        disabled={addingPresetId !== null}
                        onClick={() => void addPresetInstance(preset.presetId)}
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
                      className="mt-2 rounded-lg border border-destructive/40 bg-destructive/10 px-2 py-1.5 text-[11px] text-destructive"
                    >
                      {t("preset.addFailed")}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfigOpen(false)}>
              {t("preset.close")}
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
