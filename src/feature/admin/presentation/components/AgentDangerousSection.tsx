"use client";

import type {
  AdminAgentView,
  AgentChatConfigView,
  AgentContextConfigView,
} from "@/feature/admin/validation";
import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/feature/admin/domain/agent-config";

import AgentDangerousConfig from "./AgentDangerousConfig";

type AgentDangerousSectionProps = {
  draft: AdminAgentView;
  chat: AgentChatConfigView;
  modifiedFields: ReadonlySet<string>;
  fieldErrors: ReadonlySet<string>;
  disabled: boolean;
  onDraftChange: (draft: AdminAgentView) => void;
};

export default function AgentDangerousSection({
  draft,
  chat,
  modifiedFields,
  fieldErrors,
  disabled,
  onDraftChange,
}: AgentDangerousSectionProps) {
  const patchContext = (patch: Partial<AgentContextConfigView>) =>
    onDraftChange({
      ...draft,
      chatConfig: {
        ...chat,
        contextConfig: { ...chat.contextConfig, ...patch },
      },
    });

  return (
    <AgentDangerousConfig
      context={chat.contextConfig}
      stopOnReject={chat.reactConfig.stopOnReject}
      interruptionRaiseCancelledError={
        chat.reactConfig.interruptionRaiseCancelledError
      }
      modifiedFields={modifiedFields}
      fieldErrors={fieldErrors}
      disabled={disabled}
      onChangeContext={patchContext}
      onChangeReact={(patch) =>
        onDraftChange({
          ...draft,
          chatConfig: {
            ...chat,
            reactConfig: { ...chat.reactConfig, ...patch },
          },
        })
      }
      onResetDefaults={() =>
        onDraftChange({
          ...draft,
          chatConfig: {
            ...chat,
            contextConfig: {
              ...chat.contextConfig,
              ...AGENT_CHAT_CONFIG_DEFAULTS.contextConfig,
            },
            reactConfig: {
              ...chat.reactConfig,
              stopOnReject: AGENT_CHAT_CONFIG_DEFAULTS.reactConfig.stopOnReject,
              interruptionRaiseCancelledError:
                AGENT_CHAT_CONFIG_DEFAULTS.reactConfig
                  .interruptionRaiseCancelledError,
            },
          },
        })
      }
    />
  );
}
