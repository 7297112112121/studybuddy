"use client";

/**
 * 角色确认交互卡(纯展示):对话消息流内嵌表单卡,样式蓝本为草稿条目
 * role-confirm-card——标题行 + 名称输入组 + 多行内容编辑组 + 操作失败
 * 文案位 + 动作行;危险变体(删除确认)与只读变体(复述确认)经属性
 * 切换。全部文案与数据经属性传入,业务文案与执行编排由调用侧装配;
 * 动画只用 transform 与 opacity,motion-reduce 直接切换。
 */
import { useId } from "react";
import { AlertCircle, Loader2, PenLine, Trash2 } from "lucide-react";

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

/** 输入控件共用边框与聚焦/错误样式(150ms 聚焦过渡)。 */
const fieldBase =
  "w-full rounded-lg border px-3 text-sm text-foreground outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground/60 ";
const fieldIdle =
  "border-input focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring";
const fieldInvalid =
  "border-destructive focus-visible:border-destructive focus-visible:ring-2 focus-visible:ring-destructive/20";
const fieldReadonly = "border-input bg-muted cursor-not-allowed";

/** 错误文案位:淡入上浮浮现(200ms ease-out),警示图标与文字同步呈现。 */
function FieldError({ message }: { message: string }) {
  return (
    <p className="flex items-center gap-1 text-xs text-destructive animate-in fade-in slide-in-from-bottom-1 duration-200 ease-out">
      <AlertCircle className="size-3 shrink-0" aria-hidden />
      <span>{message}</span>
    </p>
  );
}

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
  // 标签与控件显式关联(可访问性);useId 保证多卡在场时 id 唯一
  const nameId = useId();
  const contentId = useId();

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

      {/* 名称输入组:标签 + 输入框 + 校验错误位 */}
      <div className="flex flex-col gap-1">
        <label
          htmlFor={nameId}
          className="text-xs font-medium text-muted-foreground"
        >
          {nameLabel}
        </label>
        <input
          id={nameId}
          type="text"
          value={nameValue}
          maxLength={nameMaxLength}
          disabled={controlsDisabled}
          onChange={(event) => onNameChange?.(event.target.value)}
          aria-invalid={nameError !== null}
          className={`${fieldBase} h-9 ${controlsDisabled ? fieldReadonly : nameError ? fieldInvalid : fieldIdle}`}
        />
        {nameError !== null && <FieldError message={nameError} />}
      </div>

      {/* 内容编辑组:标签 + 多行编辑区 + 校验错误位 + 字数计数 */}
      <div className="flex flex-col gap-1">
        <label
          htmlFor={contentId}
          className="text-xs font-medium text-muted-foreground"
        >
          {contentLabel}
        </label>
        <textarea
          id={contentId}
          rows={3}
          value={contentValue}
          maxLength={contentMaxLength}
          disabled={controlsDisabled}
          onChange={(event) => onContentChange?.(event.target.value)}
          aria-invalid={contentError !== null}
          className={`${fieldBase} h-24 resize-none py-2 leading-6 ${controlsDisabled ? fieldReadonly : contentError ? fieldInvalid : fieldIdle}`}
        />
        {contentError !== null && <FieldError message={contentError} />}
        {contentMaxLength !== undefined && (
          <p className="text-right text-xs text-muted-foreground">
            {contentValue.length} / {contentMaxLength}
          </p>
        )}
      </div>

      {/* 操作失败文案位(条件呈现,与既有失败行同族样式) */}
      {actionError !== null && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive animate-in fade-in slide-in-from-bottom-1 duration-200 ease-out">
          <AlertCircle className="size-3.5 shrink-0" aria-hidden />
          <span>{actionError}</span>
        </div>
      )}

      {/* 动作行:次按钮居左、主按钮居右;提交中禁点并旋转图标 */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="h-9 cursor-pointer rounded-lg border border-border px-4 text-sm text-foreground transition-all duration-150 hover:bg-accent active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {cancelText}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={controlsDisabled}
          className={`flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-medium text-white transition-all duration-150 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40 ${
            destructive
              ? "bg-destructive hover:bg-destructive/90"
              : "bg-primary hover:bg-primary/90"
          }`}
        >
          {submitting && (
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
          )}
          {confirmText}
        </button>
      </div>
    </section>
  );
}
