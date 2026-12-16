"use client";

/**
 * 附件读取失败提示块:alert 语义呈现文件名与失败文案,移除重试回调
 * 上抛;失败编排归挂接层。
 */
type Props = {
  filename: string;
  message: string;
  retryLabel: string;
  onRemoveRetry: () => void;
};

export default function ChatAttachmentFailed({
  filename,
  message,
  retryLabel,
  onRemoveRetry,
}: Props) {
  return (
    <div
      role="alert"
      className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
    >
      <span aria-hidden>⚠</span>
      <span>{message}</span>
      <span className="font-medium">{filename}</span>
      <button
        type="button"
        onClick={onRemoveRetry}
        className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 active:scale-95"
      >
        {retryLabel}
      </button>
    </div>
  );
}
