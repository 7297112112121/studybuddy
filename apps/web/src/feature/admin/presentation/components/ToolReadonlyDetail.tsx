"use client";

import { useTranslations } from "next-intl";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  TOOL_GROUP_WEB_SEARCH,
  type AdminToolView,
} from "@/feature/tool/validation";

import ToolCredentialFields, {
  type ToolCredentialFieldsProps,
} from "./ToolCredentialFields";

type ToolReadonlyDetailProps = {
  tool: AdminToolView;
  toggling: boolean;
  onToggle: (tool: AdminToolView, enabled: boolean) => void;
  /** 联网搜索密钥配置区载荷(仅联网搜索组成员呈现,A-1)。 */
  credential?: ToolCredentialFieldsProps | null;
};

export default function ToolReadonlyDetail({
  tool,
  toggling,
  onToggle,
  credential,
}: ToolReadonlyDetailProps) {
  const t = useTranslations("admin");

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
        <div className="flex flex-col gap-1">
          <Label className="text-xs text-muted-foreground">
            {t("tools.name")}
          </Label>
          <p className="text-sm">{tool.name}</p>
        </div>
        {tool.key !== null && (
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-muted-foreground">
              {t("tools.key")}
            </Label>
            <p className="font-mono text-xs text-muted-foreground">
              {tool.key}
            </p>
          </div>
        )}
        {tool.description !== "" && (
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-muted-foreground">
              {t("tools.description")}
            </Label>
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">
              {tool.description}
            </p>
          </div>
        )}
        {tool.toolGroupKey === TOOL_GROUP_WEB_SEARCH && credential != null && (
          <div className="border-t border-border pt-4">
            <ToolCredentialFields {...credential} />
          </div>
        )}
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
          {t("tools.readonlyNotice")}
        </p>
      </div>
      <div className="flex items-center gap-2 border-t border-border px-4 py-4">
        <Switch
          id="tool-state"
          checked={tool.enabled}
          disabled={toggling}
          onCheckedChange={(checked) => onToggle(tool, checked)}
        />
        <Label htmlFor="tool-state" className="text-xs text-muted-foreground">
          {tool.enabled ? t("tools.enabled") : t("tools.disabled")}
        </Label>
      </div>
    </>
  );
}
