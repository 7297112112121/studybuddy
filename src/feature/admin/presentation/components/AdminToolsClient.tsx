"use client";

/**
 * 工具管理页客户端边界:store 居中接线——取数 effect 调 store action,
 * 面板事件直转 action;清单失败分派走统一失败分支策略(UNAUTHORIZED
 * 跳登录,其余经 loadError 呈现错误条)。
 */
import { useEffect } from "react";
import { useTranslations } from "next-intl";

import { useApiFailureHandler } from "@/share/api/contract";
import { useToolStore } from "@/feature/tool/presentation/store";
import { deriveToolGroups } from "@/feature/tool/domain/tool-groups";
import ToolPanel from "@/feature/admin/presentation/components/ToolPanel";

export default function AdminToolsClient() {
  const t = useTranslations("admin");
  const {
    tools,
    toolsLoadError,
    selectedToolId,
    toolDraft,
    toolFieldErrors,
    toolSaveError,
    toolToggling,
    kickAgents,
    kickLoading,
    groupKickAgents,
    groupKickLoading,
    loadTools,
    selectTool,
    createTool,
    setToolDraft,
    saveToolDraft,
    discardToolDraft,
    toggleToolState,
    confirmKick,
    cancelKick,
    toggleGroupState,
    confirmGroupKick,
    cancelGroupKick,
    toolCredentialApiKey,
    toolCredentialFieldErrors,
    toolCredentialSaving,
    toolCredentialSaveError,
    setToolCredentialApiKey,
    saveToolCredential,
  } = useToolStore();
  const handleApiFailure = useApiFailureHandler();
  const selectedTool = tools.find((tool) => tool.id === selectedToolId) ?? null;
  const credential = selectedTool
    ? {
        hasCredential: selectedTool.hasCredential,
        apiKey: toolCredentialApiKey,
        fieldErrors: new Set(toolCredentialFieldErrors),
        saving: toolCredentialSaving,
        saveError: toolCredentialSaveError,
        onApiKeyChange: setToolCredentialApiKey,
        onSave: () => {
          void saveToolCredential();
        },
      }
    : null;

  useEffect(() => {
    void loadTools().then((result) => {
      if (!result) return;
      if (!result.ok) {
        void handleApiFailure(result, {
          onFailure: () => {
            // 清单装载失败经 loadError 呈现错误条与重试;错误码细节归
            // 日志留痕(契约切面)
          },
        });
      }
    });
  }, [loadTools, handleApiFailure]);

  return (
    <ToolPanel
      tools={tools}
      groups={deriveToolGroups(tools)}
      selectedId={selectedToolId}
      draft={toolDraft}
      fieldErrors={new Set(toolFieldErrors)}
      saveError={toolSaveError}
      loadError={toolsLoadError}
      toggling={toolToggling}
      kickAgents={kickAgents}
      kickLoading={kickLoading}
      groupKickAgents={groupKickAgents}
      groupKickLoading={groupKickLoading}
      onSelect={selectTool}
      onCreate={() => createTool(t("tools.create"))}
      onDraftChange={setToolDraft}
      onSave={() => void saveToolDraft()}
      onDiscard={discardToolDraft}
      onToggle={(tool, enabled) => void toggleToolState(tool, enabled)}
      onConfirmKick={() => void confirmKick()}
      onCancelKick={cancelKick}
      onToggleGroup={(groupKey, enabled) =>
        void toggleGroupState(groupKey, enabled)
      }
      onConfirmGroupKick={() => void confirmGroupKick()}
      onCancelGroupKick={cancelGroupKick}
      onRetry={() => void loadTools()}
      credential={credential}
    />
  );
}
