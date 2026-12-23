"use client";

import { useTranslations } from "next-intl";

import type { AdminAgentView } from "@/feature/admin/validation";
import { diffFieldKeys } from "@/feature/admin/domain/agent-config";

import AgentConfigForm from "./AgentConfigForm";
import AgentDetailFooter from "./AgentDetailFooter";
import type { AgentManagerPanelProps } from "./AgentManagerPanel.types";
import DispatchSection from "./DispatchSection";

type AgentManagerDetailSectionProps = Pick<
  AgentManagerPanelProps,
  | "modelConfigs"
  | "tools"
  | "agentToolIds"
  | "fieldErrors"
  | "onDraftChange"
  | "onToggleTool"
  | "onDiscard"
  | "saveError"
  | "onSave"
  | "onTogglePublish"
  | "onDeleteAgent"
  | "pendingPublish"
  | "publishing"
  | "publishError"
  | "publishErrorCode"
  | "onConfirmPublish"
  | "onCancelPublish"
  | "dispatchRules"
  | "dispatchLoadError"
  | "dispatchCreateOpen"
  | "dispatchCreating"
  | "dispatchError"
  | "pendingDispatchToggle"
  | "pendingDispatchDeleteId"
  | "onLoadDispatchRulesRetry"
  | "onCreateDispatch"
  | "onSubmitDispatchCreate"
  | "onCancelDispatchCreate"
  | "onToggleDispatchRequest"
  | "onConfirmDispatchToggle"
  | "onCancelDispatchToggle"
  | "onDeleteDispatchRequest"
  | "onConfirmDispatchDelete"
  | "onCancelDispatchDelete"
  | "pendingPresetUpdate"
  | "presetUpdating"
  | "presetUpdateError"
  | "onRequestPresetUpdate"
  | "onConfirmPresetUpdate"
  | "onCancelPresetUpdate"
> & {
  selected: AdminAgentView;
  draft: AdminAgentView;
  modified: boolean;
};

export default function AgentManagerDetailSection(
  props: AgentManagerDetailSectionProps,
) {
  const t = useTranslations("admin");
  const { selected, draft } = props;

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      {props.modified && (
        <div className="flex items-center justify-between gap-2 border-b border-border bg-primary/5 px-4 py-2 text-xs text-primary">
          <span>{t("panel.unsaved")}</span>
          {selected.editable && (
            <button
              type="button"
              onClick={props.onDiscard}
              className="transition-colors hover:underline"
            >
              {t("panel.discard")}
            </button>
          )}
        </div>
      )}
      {selected.isPreset === true &&
        selected.presetUpdateAvailable === true &&
        selected.editable && (
          <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-2 text-xs">
            <span>{t("preset.updateAvailable")}</span>
            <button
              type="button"
              onClick={props.onRequestPresetUpdate}
              className="font-medium text-primary transition-colors hover:underline"
            >
              {t("preset.updateAction")}
            </button>
          </div>
        )}
      <div className="flex min-h-0 flex-1 flex-col px-4 py-4">
        <AgentConfigForm
          draft={draft}
          modelConfigs={props.modelConfigs}
          tools={props.tools}
          agentToolIds={props.agentToolIds}
          modifiedFields={
            props.modified
              ? new Set(diffFieldKeys(selected, draft))
              : new Set<string>()
          }
          fieldErrors={props.fieldErrors}
          disabled={!selected.editable}
          isPreset={selected.isPreset === true}
          onDraftChange={props.onDraftChange}
          onToggleTool={props.onToggleTool}
        />
        {selected.createdAt !== "" && (
          <DispatchSection
            rules={props.dispatchRules}
            agentPublished={selected.published !== false}
            createOpen={props.dispatchCreateOpen}
            creating={props.dispatchCreating}
            createError={props.dispatchError}
            pendingToggle={props.pendingDispatchToggle}
            pendingDeleteId={props.pendingDispatchDeleteId}
            loadError={props.dispatchLoadError}
            onRetry={props.onLoadDispatchRulesRetry}
            onCreate={props.onCreateDispatch}
            onCancelCreate={props.onCancelDispatchCreate}
            onSubmitCreate={props.onSubmitDispatchCreate}
            onToggleRequest={props.onToggleDispatchRequest}
            onConfirmToggle={props.onConfirmDispatchToggle}
            onCancelToggle={props.onCancelDispatchToggle}
            onDeleteRequest={props.onDeleteDispatchRequest}
            onConfirmDelete={props.onConfirmDispatchDelete}
            onCancelDelete={props.onCancelDispatchDelete}
          />
        )}
      </div>
      {selected.editable && (
        <AgentDetailFooter
          agentId={selected.id}
          agentName={selected.name}
          persisted={selected.createdAt !== ""}
          published={selected.published !== false}
          saveError={props.saveError}
          onSave={props.onSave}
          onDiscard={props.onDiscard}
          onTogglePublish={props.onTogglePublish}
          onDeleteAgent={props.onDeleteAgent}
          pendingPublish={props.pendingPublish}
          publishing={props.publishing}
          publishError={props.publishError}
          publishErrorCode={props.publishErrorCode}
          onConfirmPublish={props.onConfirmPublish}
          onCancelPublish={props.onCancelPublish}
        />
      )}
      {!selected.editable && <div className="pb-4" />}
    </section>
  );
}
