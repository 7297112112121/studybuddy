"use client";

/**
 * 角色确认交互卡(纯展示):对话消息流内嵌表单卡,样式蓝本为草稿条目
 * role-confirm-card——标题行 + 名称输入组 + 多行内容编辑组 + 操作失败
 * 文案位 + 动作行;危险变体(删除确认)与只读变体(复述确认)经属性
 * 切换。全部文案与数据经属性传入,业务文案与执行编排由调用侧装配;
 * 动画只用 transform 与 opacity,motion-reduce 直接切换。
 */
import { AlertCircle, PenLine, Trash2 } from "lucide-react";

import RoleConfirmActions from "./RoleConfirmActions";
import RoleConfirmFields from "./RoleConfirmFields";

export type RoleConfirmCardVariant = "default" | "destructive";

type RoleConfirmCardProps = {
  title: string;
  variant?: RoleConfirmCardVariant;
  nameLabel: string;
  nameValue: string;
  nameMaxLength?: number;
  nameError?: string | null;
  contentLabel: string;
  contentValue: string;
  contentMaxLength?: number;
  contentError?: string | null;
  actionError?: string | null;
  readOnly?: boolean;
  submitting?: boolean;
  confirmText: string;
  cancelText: string;
  onNameChange?: (value: string) => void;
  onContentChange?: (value: string) => void;
  onConfirm?: () => void;
  onCancel?: () => void;
};

export default function RoleConfirmCard({
  title,
  variant = "default",
  nameLabel,
  nameValue,
  nameMaxLength,
  nameError = null,
  contentLabel,
  contentValue,
  contentMaxLength,
  contentError = null,
  actionError = null,
  readOnly = false,
  submitting = false,
  confirmText,
  cancelText,
  onNameChange,
  onContentChange,
  onConfirm,
  onCancel,
}: RoleConfirmCardProps) {
  const destructive = variant === "destructive";
  const controlsDisabled = readOnly || submitting;

  return (
    <section
      aria-label={title}
      className="flex w-full max-w-[70%] flex-col gap-3 rounded-xl border border-border bg-background p-4 shadow-[0_1px_2px_rgba(0,0,0,0.05)] motion-reduce:animate-none animate-in fade-in slide-in-from-bottom-3 duration-[250ms] ease-out"
    >
      {/* 标题行:变体图标 + 动作名(危险变体转红) */}
      <div className="flex items-center gap-2">
        {destructive ? (
          <Trash2 className="size-4 text-destructive" aria-hidden />
        ) : (
          <PenLine className="size-4 text-primary" aria-hidden />
        )}
        <h3
          className={`text-sm font-semibold ${destructive ? "text-destructive" : "text-foreground"}`}
        >
          {title}
        </h3>
      </div>

      <RoleConfirmFields
        nameLabel={nameLabel}
        nameValue={nameValue}
        nameMaxLength={nameMaxLength}
        nameError={nameError}
        contentLabel={contentLabel}
        contentValue={contentValue}
        contentMaxLength={contentMaxLength}
        contentError={contentError}
        controlsDisabled={controlsDisabled}
        onNameChange={onNameChange}
        onContentChange={onContentChange}
      />

      {/* 操作失败文案位(条件呈现,与既有失败行同族样式) */}
      {actionError !== null && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive animate-in fade-in slide-in-from-bottom-1 duration-200 ease-out">
          <AlertCircle className="size-3.5 shrink-0" aria-hidden />
          <span>{actionError}</span>
        </div>
      )}

      <RoleConfirmActions
        destructive={destructive}
        controlsDisabled={controlsDisabled}
        submitting={submitting}
        confirmText={confirmText}
        cancelText={cancelText}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    </section>
  );
}
