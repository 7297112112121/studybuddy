"use client";

/**
 * 高危配置折叠区(受控字段 + 内部展开 UI 态):默认收起,首次展开需经
 * 警示确认层,确认后自由收放;「恢复框架默认」整组回默认值。误配会破坏
 * 上下文压缩与中断语义,故与调优区分区呈现。
 */
import { useTranslations } from "next-intl";

import type { AgentContextConfigView } from "@/feature/admin/validation";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

import AgentDangerousConfirmDialog from "./AgentDangerousConfirmDialog";
import AgentDangerousRatioFields from "./AgentDangerousRatioFields";
import AgentDangerousSwitchFields from "./AgentDangerousSwitchFields";
import AgentDangerousTextFields from "./AgentDangerousTextFields";
import { useAgentDangerousConfig } from "./useAgentDangerousConfig";

type AgentDangerousConfigProps = {
  context: AgentContextConfigView;
  stopOnReject: boolean;
  interruptionRaiseCancelledError: boolean;
  modifiedFields: ReadonlySet<string>;
  fieldErrors: ReadonlySet<string>;
  disabled: boolean;
  onChangeContext: (patch: Partial<AgentContextConfigView>) => void;
  onChangeReact: (patch: {
    stopOnReject: boolean;
    interruptionRaiseCancelledError: boolean;
  }) => void;
  onResetDefaults: () => void;
};

export default function AgentDangerousConfig(props: AgentDangerousConfigProps) {
  const t = useTranslations("admin");
  const {
    expanded,
    confirming,
    handleOpenChange,
    handleTriggerClick,
    confirmExpand,
    cancelConfirm,
  } = useAgentDangerousConfig();

  return (
    <Collapsible
      open={expanded}
      onOpenChange={handleOpenChange}
      className="rounded-lg border border-destructive/40"
    >
      <div className="flex items-center justify-between px-3 py-2">
        <CollapsibleTrigger
          disabled={props.disabled}
          onClick={handleTriggerClick}
          className="flex items-center gap-2 text-sm font-medium text-destructive transition-colors hover:underline disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span aria-hidden>⚠</span>
          {t("config.dangerous.title")}
        </CollapsibleTrigger>
        {expanded && (
          <button
            type="button"
            disabled={props.disabled}
            onClick={props.onResetDefaults}
            className="text-xs text-muted-foreground transition-colors hover:text-foreground hover:underline disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("config.dangerous.resetDefaults")}
          </button>
        )}
      </div>
      <CollapsibleContent>
        <div className="flex flex-col gap-4 border-t border-destructive/30 px-3 py-3">
          <p className="text-xs text-muted-foreground">
            {t("config.dangerous.warning")}
          </p>
          <AgentDangerousRatioFields
            context={props.context}
            fieldErrors={props.fieldErrors}
            disabled={props.disabled}
            onChangeContext={props.onChangeContext}
          />
          <AgentDangerousTextFields
            context={props.context}
            fieldErrors={props.fieldErrors}
            disabled={props.disabled}
            onChangeContext={props.onChangeContext}
          />
          <AgentDangerousSwitchFields
            stopOnReject={props.stopOnReject}
            interruptionRaiseCancelledError={
              props.interruptionRaiseCancelledError
            }
            disabled={props.disabled}
            onChangeReact={props.onChangeReact}
          />
        </div>
      </CollapsibleContent>
      <AgentDangerousConfirmDialog
        open={confirming}
        onCancel={cancelConfirm}
        onConfirm={confirmExpand}
      />
    </Collapsible>
  );
}
