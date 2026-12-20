"use client";

import { useTranslations } from "next-intl";

import type {
  AdminAgentView,
  AgentChatConfigView,
} from "@/feature/admin/validation";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

type AgentInviteConfigFieldsProps = {
  draft: AdminAgentView;
  chat: AgentChatConfigView;
  fieldErrors: ReadonlySet<string>;
  disabled: boolean;
  presetLock: boolean;
  onDraftChange: (draft: AdminAgentView) => void;
};

export default function AgentInviteConfigFields({
  draft,
  chat,
  fieldErrors,
  disabled,
  presetLock,
  onDraftChange,
}: AgentInviteConfigFieldsProps) {
  const t = useTranslations("admin");

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs text-muted-foreground" htmlFor="invitable">
          {t("config.field.invitable")}
        </Label>
        <Switch
          id="invitable"
          checked={chat.inviteConfig.invitable}
          disabled={disabled || presetLock}
          onCheckedChange={(checked) =>
            onDraftChange({
              ...draft,
              chatConfig: {
                ...chat,
                inviteConfig: {
                  ...chat.inviteConfig,
                  invitable: checked,
                },
              },
            })
          }
        />
      </div>
      <textarea
        id="invite-description"
        rows={3}
        value={chat.inviteConfig.inviteDescription ?? ""}
        disabled={disabled || presetLock}
        placeholder={t("config.inviteDescriptionPlaceholder")}
        aria-invalid={fieldErrors.has("inviteDescription") ? true : undefined}
        onChange={(event) =>
          onDraftChange({
            ...draft,
            chatConfig: {
              ...chat,
              inviteConfig: {
                ...chat.inviteConfig,
                inviteDescription: event.target.value,
              },
            },
          })
        }
        className="resize-y rounded-lg border border-input bg-muted/60 p-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
      />
      {fieldErrors.has("inviteDescription") && (
        <p className="text-xs text-destructive">
          {t("config.error.inviteDescription")}
        </p>
      )}
    </div>
  );
}
