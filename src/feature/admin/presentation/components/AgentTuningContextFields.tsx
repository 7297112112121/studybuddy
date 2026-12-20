"use client";

import { useTranslations } from "next-intl";

import type {
  AdminAgentView,
  AgentChatConfigView,
  AgentContextConfigView,
} from "@/feature/admin/validation";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

type AgentTuningContextFieldsProps = {
  draft: AdminAgentView;
  chat: AgentChatConfigView;
  disabled: boolean;
  presetLock: boolean;
  onDraftChange: (draft: AdminAgentView) => void;
};

/** 调优区布尔字段元数据。 */
const NORMAL_BOOLEAN_FIELDS = [
  { key: "compressionToolEnabled", id: "compression-tool-enabled" },
  {
    key: "compressionFallbackToTruncation",
    id: "compression-fallback-truncation",
  },
] as const;

export default function AgentTuningContextFields({
  draft,
  chat,
  disabled,
  presetLock,
  onDraftChange,
}: AgentTuningContextFieldsProps) {
  const t = useTranslations("admin");
  const patchContext = (patch: Partial<AgentContextConfigView>) =>
    onDraftChange({
      ...draft,
      chatConfig: {
        ...chat,
        contextConfig: { ...chat.contextConfig, ...patch },
      },
    });

  return (
    <>
      {NORMAL_BOOLEAN_FIELDS.map((field) => (
        <div
          key={field.key}
          className="flex items-center justify-between gap-2"
        >
          <Label className="text-xs text-muted-foreground" htmlFor={field.id}>
            {t(`config.field.${field.key}`)}
          </Label>
          <Switch
            id={field.id}
            checked={chat.contextConfig[field.key]}
            disabled={disabled || presetLock}
            onCheckedChange={(checked) =>
              patchContext({
                [field.key]: checked,
              } as Partial<AgentContextConfigView>)
            }
          />
        </div>
      ))}
      <div className="flex flex-col gap-1">
        <Label
          className="text-xs text-muted-foreground"
          htmlFor="interruption-message"
        >
          {t("config.field.interruptionMessage")}
        </Label>
        <input
          id="interruption-message"
          value={chat.reactConfig.interruptionMessage}
          disabled={disabled || presetLock}
          onChange={(event) =>
            onDraftChange({
              ...draft,
              chatConfig: {
                ...chat,
                reactConfig: {
                  ...chat.reactConfig,
                  interruptionMessage: event.target.value,
                },
              },
            })
          }
          className="h-9 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
        />
      </div>
    </>
  );
}
