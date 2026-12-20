"use client";

import { useTranslations } from "next-intl";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type ToolKickConfirmDialogProps = {
  kind: "tool" | "group";
  open: boolean;
  agents: { agentId: string; agentName: string }[];
  loading: boolean;
  toggling: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

const LABEL_KEYS = {
  tool: {
    title: "tools.kickTitle",
    desc: "tools.kickDesc",
    confirm: "tools.kickConfirm",
  },
  group: {
    title: "tools.groupKickTitle",
    desc: "tools.groupKickDesc",
    confirm: "tools.groupKickConfirm",
  },
} as const;

export default function ToolKickConfirmDialog({
  kind,
  open,
  agents,
  loading,
  toggling,
  onConfirm,
  onCancel,
}: ToolKickConfirmDialogProps) {
  const t = useTranslations("admin");
  const keys = LABEL_KEYS[kind];

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>{t(keys.title)}</AlertDialogTitle>
        <AlertDialogDescription>
          {t(keys.desc, { count: agents.length })}
        </AlertDialogDescription>
        {loading ? (
          <p className="text-xs text-muted-foreground">
            {t("tools.kickLoading")}
          </p>
        ) : (
          <ul className="max-h-40 overflow-y-auto rounded-lg border border-border bg-muted/60 p-2 text-xs text-muted-foreground">
            {agents.map((agent) => (
              <li key={agent.agentId} className="py-0.5">
                {agent.agentName}
              </li>
            ))}
          </ul>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>{t("tools.cancel")}</AlertDialogCancel>
          <AlertDialogAction disabled={loading || toggling} onClick={onConfirm}>
            {t(keys.confirm)}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
