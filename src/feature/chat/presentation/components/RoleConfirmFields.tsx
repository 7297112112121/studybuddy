"use client";

import { useId } from "react";

import RoleConfirmFieldError from "./RoleConfirmFieldError";

/** 输入控件共用边框与聚焦/错误样式(150ms 聚焦过渡)。 */
const fieldBase =
  "w-full rounded-lg border px-3 text-sm text-foreground outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground/60 ";
const fieldIdle =
  "border-input focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring";
const fieldInvalid =
  "border-destructive focus-visible:border-destructive focus-visible:ring-2 focus-visible:ring-destructive/20";
const fieldReadonly = "border-input bg-muted cursor-not-allowed";

type RoleConfirmFieldsProps = {
  nameLabel: string;
  nameValue: string;
  nameMaxLength?: number;
  nameError: string | null;
  contentLabel: string;
  contentValue: string;
  contentMaxLength?: number;
  contentError: string | null;
  controlsDisabled: boolean;
  onNameChange?: (value: string) => void;
  onContentChange?: (value: string) => void;
};

export default function RoleConfirmFields({
  nameLabel,
  nameValue,
  nameMaxLength,
  nameError,
  contentLabel,
  contentValue,
  contentMaxLength,
  contentError,
  controlsDisabled,
  onNameChange,
  onContentChange,
}: RoleConfirmFieldsProps) {
  // 标签与控件显式关联(可访问性);useId 保证多卡在场时 id 唯一
  const nameId = useId();
  const contentId = useId();

  return (
    <>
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
        {nameError !== null && <RoleConfirmFieldError message={nameError} />}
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
        {contentError !== null && (
          <RoleConfirmFieldError message={contentError} />
        )}
        {contentMaxLength !== undefined && (
          <p className="text-right text-xs text-muted-foreground">
            {contentValue.length} / {contentMaxLength}
          </p>
        )}
      </div>
    </>
  );
}
