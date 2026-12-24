"use client";

import { useTranslations } from "next-intl";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

type AgentDangerousSwitchFieldsProps = {
  stopOnReject: boolean;
  interruptionRaiseCancelledError: boolean;
  disabled: boolean;
  onChangeReact: (patch: {
    stopOnReject: boolean;
    interruptionRaiseCancelledError: boolean;
  }) => void;
};

export default function AgentDangerousSwitchFields({
  stopOnReject,
  interruptionRaiseCancelledError,
  disabled,
  onChangeReact,
}: AgentDangerousSwitchFieldsProps) {
  const t = useTranslations("admin");

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <Label
          className="text-xs text-muted-foreground"
          htmlFor="stop-on-reject"
        >
          {t("config.field.stopOnReject")}
        </Label>
        <Switch
          id="stop-on-reject"
          checked={stopOnReject}
          disabled={disabled}
          onCheckedChange={(checked) =>
            onChangeReact({
              stopOnReject: checked,
              interruptionRaiseCancelledError,
            })
          }
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <Label
          className="text-xs text-muted-foreground"
          htmlFor="interruption-raise-cancelled"
        >
          {t("config.field.interruptionRaiseCancelledError")}
        </Label>
        <Switch
          id="interruption-raise-cancelled"
          checked={interruptionRaiseCancelledError}
          disabled={disabled}
          onCheckedChange={(checked) =>
            onChangeReact({
              stopOnReject,
              interruptionRaiseCancelledError: checked,
            })
          }
        />
      </div>
    </>
  );
}
