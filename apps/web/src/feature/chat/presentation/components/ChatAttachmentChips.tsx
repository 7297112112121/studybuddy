"use client";

/**
 * 已选附件 chip 列表:文件名展示与逐 chip 移除;空列表零渲染,校验与
 * 发送装配归挂接层。
 */
export type PendingAttachment = {
  filename: string;
  size: number;
  mediaType: string;
  dataUrl: string;
};

type Props = {
  attachments: PendingAttachment[];
  onRemove: (index: number) => void;
  removeLabel: string;
};

export default function ChatAttachmentChips({
  attachments,
  onRemove,
  removeLabel,
}: Props) {
  if (attachments.length === 0) return null;

  return (
    <ul className="flex flex-wrap gap-2 px-1 pt-2">
      {attachments.map((attachment, index) => (
        <li
          key={`${attachment.filename}-${index}`}
          className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs"
        >
          <span className="max-w-40 truncate" title={attachment.filename}>
            {attachment.filename}
          </span>
          <button
            type="button"
            aria-label={removeLabel}
            onClick={() => onRemove(index)}
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            <span aria-hidden>×</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
