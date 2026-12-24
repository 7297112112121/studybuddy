"use client";

/**
 * 模型配置面板(受控纯展示):左侧清单 + 右侧表单(名称/类型/模型名/
 * API Key/Base URL);apiKey 只写不读(编辑回显恒空,留空提交 = 保留旧值),
 * 删除经确认层,被绑定阻止呈专用提示;本件不持业务状态。
 */
import { useTranslations } from "next-intl";

import type { ModelConfigView } from "@/feature/model-config/validation";
import type { CredentialTypeItem } from "@/share/ai/agent-client";
import type { ModelConfigDraft } from "@/feature/model-config/domain/model-config-draft";

import ModelConfigCredentialFields from "./ModelConfigCredentialFields";
import ModelConfigFooter from "./ModelConfigFooter";
import ModelConfigIdentifierFields from "./ModelConfigIdentifierFields";
import ModelConfigListColumn from "./ModelConfigListColumn";
import { useModelConfigPanel } from "./useModelConfigPanel";

type ModelConfigPanelProps = {
  configs: ModelConfigView[];
  /** 官方凭据类型注册表(类型下拉源)。 */
  credentialTypes: CredentialTypeItem[];
  selectedId: string | null;
  draft: ModelConfigDraft | null;
  saveError: boolean;
  deleting: boolean;
  deleteError: boolean;
  deleteBlocked: boolean;
  fieldErrors: ReadonlySet<string>;
  loadError: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDraftChange: (draft: ModelConfigDraft) => void;
  onSave: () => void;
  onDiscard: () => void;
  onDelete: () => void;
  onRetry: () => void;
};

export default function ModelConfigPanel(props: ModelConfigPanelProps) {
  const t = useTranslations("admin");
  const draft = props.draft;
  const {
    confirmingDelete,
    isNew,
    requestDelete,
    cancelDelete,
    confirmDelete,
  } = useModelConfigPanel({
    configs: props.configs,
    selectedId: props.selectedId,
    onDelete: props.onDelete,
  });

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden rounded-xl border border-border bg-card">
      <ModelConfigListColumn
        configs={props.configs}
        selectedId={props.selectedId}
        loadError={props.loadError}
        onCreate={props.onCreate}
        onSelect={props.onSelect}
        onRetry={props.onRetry}
      />
      <section className="flex min-w-0 flex-1 flex-col">
        {draft == null ? (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            {t("mc.emptyDetail")}
          </div>
        ) : (
          <>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
              <ModelConfigIdentifierFields
                draft={draft}
                credentialTypes={props.credentialTypes}
                fieldErrors={props.fieldErrors}
                onDraftChange={props.onDraftChange}
              />
              <ModelConfigCredentialFields
                draft={draft}
                fieldErrors={props.fieldErrors}
                isNew={isNew}
                onDraftChange={props.onDraftChange}
              />
            </div>
            <ModelConfigFooter
              isNew={isNew}
              draftName={draft.name}
              saveError={props.saveError}
              deleting={props.deleting}
              deleteError={props.deleteError}
              deleteBlocked={props.deleteBlocked}
              confirmingDelete={confirmingDelete}
              onSave={props.onSave}
              onDiscard={props.onDiscard}
              onRequestDelete={requestDelete}
              onCancelDelete={cancelDelete}
              onConfirmDelete={confirmDelete}
            />
          </>
        )}
      </section>
    </div>
  );
}
