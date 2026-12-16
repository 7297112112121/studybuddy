"use client";

/**
 * 附件按钮:可见按钮与隐藏文件输入配对,accept 由允许清单注入;选择
 * 回调上抛,校验与装配归挂接层。
 */
import { useRef } from "react";

type Props = {
  label: string;
  accept: string;
  disabled: boolean;
  onFilesSelected: (files: FileList) => void;
};

export default function ChatAttachmentButton({
  label,
  accept,
  disabled,
  onFilesSelected,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className="shrink-0 rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <span aria-hidden>📎</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        aria-label={label}
        accept={accept}
        multiple
        className="hidden"
        onChange={(event) => {
          if (event.target.files?.length) {
            onFilesSelected(event.target.files);
          }
          event.target.value = "";
        }}
      />
    </>
  );
}
