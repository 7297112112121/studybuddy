"use client";

/**
 * agent 配置表单(受控纯展示):基础与调优区平铺 + 高危折叠区委托
 * AgentDangerousConfig;修改字段高亮自证,字段值经 onDraftChange 整对象
 * 上抛,本件不持业务状态。引导配置区段已随 AXY-29 收敛退役。
 */
import { useTranslations } from "next-intl";

import type { AdminAgentView } from "@/feature/admin/validation";
import type { AdminToolView } from "@/feature/tool/validation";
import type { ModelConfigView } from "@/feature/model-config/validation";

import AgentBasicFields from "./AgentBasicFields";
import AgentDangerousSection from "./AgentDangerousSection";
import AgentInviteConfigFields from "./AgentInviteConfigFields";
import AgentToolsField from "./AgentToolsField";
import AgentTuningContextFields from "./AgentTuningContextFields";
import AgentTuningNumberFields from "./AgentTuningNumberFields";

type AgentConfigFormProps = {
  draft: AdminAgentView;
  /** 平台模型配置清单(绑定模型下拉源)。 */
  modelConfigs: ModelConfigView[];
  /** 平台工具清单(工具区段复选源)。 */
  tools: AdminToolView[];
  /** 选中工具 id 集合(整组替换草稿)。 */
  agentToolIds: ReadonlySet<string>;
  /** 修改字段键集合(未保存高亮自证)。 */
  modifiedFields: ReadonlySet<string>;
  /** 校验失败字段键集合(保存拦截就地呈现)。 */
  fieldErrors: ReadonlySet<string>;
  disabled: boolean;
  /** 预定义实例只读白名单:除模型绑定外全字段禁改(BR-03,AXY-50)。 */
  isPreset?: boolean;
  onDraftChange: (draft: AdminAgentView) => void;
  /** 工具复选勾选/取消(草稿写回)。 */
  onToggleTool: (toolId: string, checked: boolean) => void;
};

export default function AgentConfigForm(props: AgentConfigFormProps) {
  const t = useTranslations("admin");
  const { draft } = props;
  const chat = draft.chatConfig;
  // 预定义实例只读白名单:模型绑定下拉保持可选,其余字段一律禁改
  const presetLock = props.isPreset === true;
  if (chat === null || chat === undefined) {
    return null;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pr-1">
      <AgentBasicFields
        draft={draft}
        modelConfigs={props.modelConfigs}
        modifiedFields={props.modifiedFields}
        fieldErrors={props.fieldErrors}
        disabled={props.disabled}
        presetLock={presetLock}
        onDraftChange={props.onDraftChange}
      />

      <AgentToolsField
        tools={props.tools}
        agentToolIds={props.agentToolIds}
        disabled={props.disabled || presetLock}
        onToggleTool={props.onToggleTool}
      />

      <section className="flex flex-col gap-3">
        <h3 className="text-xs font-medium text-muted-foreground">
          {t("config.sectionNormal")}
        </h3>
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/40 p-3">
          <AgentTuningNumberFields
            draft={draft}
            chat={chat}
            modifiedFields={props.modifiedFields}
            fieldErrors={props.fieldErrors}
            disabled={props.disabled}
            presetLock={presetLock}
            onDraftChange={props.onDraftChange}
          />
          <AgentTuningContextFields
            draft={draft}
            chat={chat}
            disabled={props.disabled}
            presetLock={presetLock}
            onDraftChange={props.onDraftChange}
          />
          <AgentInviteConfigFields
            draft={draft}
            chat={chat}
            fieldErrors={props.fieldErrors}
            disabled={props.disabled}
            presetLock={presetLock}
            onDraftChange={props.onDraftChange}
          />
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <AgentDangerousSection
          draft={draft}
          chat={chat}
          modifiedFields={props.modifiedFields}
          fieldErrors={props.fieldErrors}
          disabled={props.disabled || presetLock}
          onDraftChange={props.onDraftChange}
        />
      </section>
    </div>
  );
}
