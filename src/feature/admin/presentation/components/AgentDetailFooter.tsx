"use client";

import { useTranslations } from "next-intl";

import { AI_ERROR } from "@/share/ai/error";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type AgentDetailFooterProps = {
  agentId: string;
  agentName: string;
  persisted: boolean;
  published: boolean;
  saveError: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onTogglePublish: (published: boolean) => void;
  onDeleteAgent: (agentId: string) => void;
  pendingPublish: boolean | null;
  publishing: boolean;
  publishError: boolean;
  publishErrorCode: string | null;
  onConfirmPublish: () => void;
  onCancelPublish: () => void;
};

export default function AgentDetailFooter({
  agentId,
  agentName,
  persisted,
  published,
  saveError,
  onSave,
  onDiscard,
  onTogglePublish,
  onDeleteAgent,
  pendingPublish,
  publishing,
  publishError,
  publishErrorCode,
  onConfirmPublish,
  onCancelPublish,
}: AgentDetailFooterProps) {
  const t = useTranslations("admin");

  return (
    <div className="flex flex-col gap-2 border-t border-border px-4 py-4">
      {saveError && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <span aria-hidden>⚠</span>
          <span>{t("panel.saveFailed")}</span>
        </div>
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onSave}
          className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
        >
          {t("panel.save")}
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className="h-9 rounded-lg border border-border px-4 text-sm text-muted-foreground transition-colors hover:bg-muted active:bg-accent"
        >
          {t("panel.discard")}
        </button>
        {/* 发布/取消发布仅对持久项开放:未持久占位无服务端资源 */}
        {persisted && (
          <>
            <button
              type="button"
              onClick={() => onTogglePublish(!published)}
              className="h-9 rounded-lg border border-primary/50 px-4 text-sm text-primary transition-colors hover:bg-primary/10 active:bg-primary/15"
            >
              {!published ? t("panel.publish") : t("panel.unpublish")}
            </button>
            <button
              type="button"
              onClick={() => onDeleteAgent(agentId)}
              className="h-9 rounded-lg border border-destructive/50 px-4 text-sm text-destructive transition-colors hover:bg-destructive/10 active:bg-destructive/15"
            >
              {t("panel.delete")}
            </button>
          </>
        )}
      </div>
      <AlertDialog
        open={pendingPublish !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) onCancelPublish();
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>
            {pendingPublish
              ? t("panel.publishConfirmTitle")
              : t("panel.unpublishConfirmTitle")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {pendingPublish
              ? t("panel.publishConfirmDesc", { name: agentName })
              : t("panel.unpublishConfirmDesc", { name: agentName })}
          </AlertDialogDescription>
          {publishError && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <span aria-hidden>⚠</span>
              <span>
                {publishErrorCode === AI_ERROR.MODEL_MISSING
                  ? t("panel.publishModelMissing")
                  : t("panel.publishFailed")}
              </span>
            </div>
          )}
          <AlertDialogFooter>
            {/* 取消经 onOpenChange(false) 单路径收口,不双发 */}
            <AlertDialogCancel>{t("panel.cancel")}</AlertDialogCancel>
            {/* 确认钮为普通 button:AlertDialogAction 点击自动关
                弹窗,失败条会随关弹窗丢失(与预定义添加弹窗同坑),
                失败后弹窗保持打开由用户显式取消 */}
            <button
              type="button"
              disabled={publishing}
              onClick={onConfirmPublish}
              className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:bg-primary/95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {pendingPublish ? t("panel.publish") : t("panel.unpublish")}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
