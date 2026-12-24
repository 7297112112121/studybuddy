/**
 * 角色确认交互卡(RoleConfirmCard):对话消息流内嵌表单卡——标题行 +
 * 名称输入组 + 多行内容编辑组 + 操作失败文案位 + 动作行(次按钮居左、
 * 主按钮居右)。全部文案与数据经属性传入,脱离具体业务场景独立成立;
 * 危险变体(删除确认)主按钮与图标转功能红;只读变体(复述确认)字段
 * 回显不可编辑。动画:卡片进入淡入上浮 250ms ease-out,错误文案浮现
 * 200ms ease-out,按钮按压 scale 0.96 100ms,提交中图标循环旋转。
 */

import { useState } from "react";
import {
  AlertCircle,
  Loader2,
  PenLine,
  Trash2,
} from "lucide-react";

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

/** 输入控件共用边框与聚焦/错误样式(150ms 聚焦过渡、200ms 错误过渡)。 */
const fieldBase =
  "w-full rounded-lg border px-3 text-sm text-[#1A1A2E] outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-[#C2C2CF] ";
const fieldIdle =
  "border-[#D9D9E3] focus:border-[#5B5BD6] focus:ring-2 focus:ring-[#5B5BD6]/20";
const fieldInvalid =
  "border-[#F53F3F] focus:border-[#F53F3F] focus:ring-2 focus:ring-[#F53F3F]/20";
const fieldReadonly = "border-[#D9D9E3] bg-[#F7F7FA] cursor-not-allowed";

/** 错误文案位:淡入上浮浮现(200ms ease-out),警示图标与文字同步呈现。 */
function FieldError({ message }: { message: string }) {
  return (
    <p className="confirm-rise flex items-center gap-1 text-xs text-[#F53F3F]">
      <AlertCircle className="size-3 shrink-0" aria-hidden />
      <span>{message}</span>
    </p>
  );
}

export function RoleConfirmCard({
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
  const primaryClass = destructive
    ? "bg-[#F53F3F] hover:bg-[#DD3D38] active:bg-[#D02F2A]"
    : "bg-[#5B5BD6] hover:bg-[#4E4EC4] active:bg-[#4646B4]";
  const controlsDisabled = readOnly || submitting;

  return (
    <section
      className="confirm-card-enter flex w-full max-w-[280px] flex-col gap-3 rounded-xl border border-[#EEF0F5] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
      aria-label={title}
    >
      {/* 标题行:变体图标 + 动作名(危险变体转红) */}
      <div className="flex items-center gap-2">
        {destructive ? (
          <Trash2 className="size-4 text-[#F53F3F]" aria-hidden />
        ) : (
          <PenLine className="size-4 text-[#5B5BD6]" aria-hidden />
        )}
        <h3
          className={`text-sm font-semibold ${destructive ? "text-[#F53F3F]" : "text-[#1A1A2E]"}`}
        >
          {title}
        </h3>
      </div>

      {/* 名称输入组:标签 + 输入框 + 校验错误位 */}
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-[#9A9AB0]">
          {nameLabel}
        </label>
        <input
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
        <label className="text-xs font-medium text-[#9A9AB0]">
          {contentLabel}
        </label>
        <textarea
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
          <p className="text-right text-xs text-[#9A9AB0]">
            {contentValue.length} / {contentMaxLength}
          </p>
        )}
      </div>

      {/* 操作失败文案位(条件呈现,与既有失败行同族样式) */}
      {actionError !== null && (
        <div className="confirm-rise flex items-center gap-2 rounded-lg border border-[#F53F3F]/40 bg-[#F53F3F]/5 px-3 py-2 text-xs text-[#F53F3F]">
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
          className="h-9 cursor-pointer rounded-lg border border-[#D9D9E3] px-4 text-sm text-[#1A1A2E] transition-all duration-150 hover:bg-[#F3F2FB] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {cancelText}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={controlsDisabled}
          className={`flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-medium text-white transition-all duration-150 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40 ${primaryClass}`}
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

/** 通用占位造数:脱离业务场景的字段与文案。 */
const DEMO_NAME_MAX = 50;
const DEMO_CONTENT_MAX = 2000;

/** 陈列页:交互演示 + 全状态陈列。 */
export default function RoleConfirmCardShowcase() {
  const [name, setName] = useState("示例名称");
  const [content, setContent] = useState("这是一段示例说明文本,可自由编辑。");
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = () => {
    setSubmitting(true);
    window.setTimeout(() => setSubmitting(false), 1200);
  };

  return (
    <div className="flex flex-wrap items-start gap-10 p-8">
      <style>{`
        @keyframes confirm-card-enter {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes confirm-fade-rise {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .confirm-card-enter { animation: confirm-card-enter 250ms ease-out; }
        .confirm-rise { animation: confirm-fade-rise 200ms ease-out; }
        @media (prefers-reduced-motion: reduce) {
          .confirm-card-enter, .confirm-rise { animation: none; }
          .confirm-card-enter *, .confirm-rise * { transition: none !important; }
        }
      `}</style>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-[#1A1A2E]">交互演示</h2>
        <RoleConfirmCard
          title="确认条目"
          nameLabel="名称"
          nameValue={name}
          nameMaxLength={DEMO_NAME_MAX}
          contentLabel="说明"
          contentValue={content}
          contentMaxLength={DEMO_CONTENT_MAX}
          submitting={submitting}
          confirmText="确认创建"
          cancelText="取消"
          onNameChange={setName}
          onContentChange={setContent}
          onConfirm={handleConfirm}
          onCancel={() => {
            setName("示例名称");
            setContent("这是一段示例说明文本,可自由编辑。");
          }}
        />
        <p className="text-xs text-[#9A9AB0]">
          可编辑名称与说明;确认按钮触发 1.2 秒提交中演示;取消重置。
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-[#1A1A2E]">状态陈列</h2>
        <div className="flex flex-col gap-4">
          {(
            [
              {
                label: "默认",
                node: (
                  <RoleConfirmCard
                    title="确认条目"
                    nameLabel="名称"
                    nameValue="示例名称"
                    nameMaxLength={DEMO_NAME_MAX}
                    contentLabel="说明"
                    contentValue="这是一段示例说明文本。"
                    contentMaxLength={DEMO_CONTENT_MAX}
                    confirmText="确认创建"
                    cancelText="取消"
                  />
                ),
              },
              {
                label: "输入聚焦(150ms 边框高亮 + 外圈)",
                node: (
                  <RoleConfirmCard
                    title="确认条目"
                    nameLabel="名称"
                    nameValue="示例名称"
                    nameMaxLength={DEMO_NAME_MAX}
                    contentLabel="说明"
                    contentValue="这是一段示例说明文本。"
                    contentMaxLength={DEMO_CONTENT_MAX}
                    confirmText="确认创建"
                    cancelText="取消"
                  />
                ),
              },
              {
                label: "名称校验错误(红边 + 图标文案浮现)",
                node: (
                  <RoleConfirmCard
                    title="确认条目"
                    nameLabel="名称"
                    nameValue=""
                    nameMaxLength={DEMO_NAME_MAX}
                    nameError="名称需为 1–50 个字"
                    contentLabel="说明"
                    contentValue="这是一段示例说明文本。"
                    contentMaxLength={DEMO_CONTENT_MAX}
                    confirmText="确认创建"
                    cancelText="取消"
                  />
                ),
              },
              {
                label: "内容校验错误",
                node: (
                  <RoleConfirmCard
                    title="确认条目"
                    nameLabel="名称"
                    nameValue="示例名称"
                    nameMaxLength={DEMO_NAME_MAX}
                    contentLabel="说明"
                    contentValue="示例文本。"
                    contentMaxLength={DEMO_CONTENT_MAX}
                    contentError="内容需为 1–2000 个字"
                    confirmText="确认创建"
                    cancelText="取消"
                  />
                ),
              },
              {
                label: "操作失败(动作行上方失败行)",
                node: (
                  <RoleConfirmCard
                    title="确认条目"
                    nameLabel="名称"
                    nameValue="示例名称"
                    nameMaxLength={DEMO_NAME_MAX}
                    contentLabel="说明"
                    contentValue="这是一段示例说明文本。"
                    contentMaxLength={DEMO_CONTENT_MAX}
                    actionError="操作没有成功,请重试"
                    confirmText="确认创建"
                    cancelText="取消"
                  />
                ),
              },
              {
                label: "提交中(按钮禁点 + 图标旋转)",
                node: (
                  <RoleConfirmCard
                    title="确认条目"
                    nameLabel="名称"
                    nameValue="示例名称"
                    nameMaxLength={DEMO_NAME_MAX}
                    contentLabel="说明"
                    contentValue="这是一段示例说明文本。"
                    contentMaxLength={DEMO_CONTENT_MAX}
                    submitting
                    confirmText="确认创建"
                    cancelText="取消"
                  />
                ),
              },
              {
                label: "只读回显(复述确认变体,字段不可编辑)",
                node: (
                  <RoleConfirmCard
                    title="确认修改"
                    nameLabel="名称"
                    nameValue="示例名称"
                    nameMaxLength={DEMO_NAME_MAX}
                    contentLabel="说明"
                    contentValue="这是一段示例说明文本。"
                    contentMaxLength={DEMO_CONTENT_MAX}
                    readOnly
                    confirmText="确认修改"
                    cancelText="取消"
                  />
                ),
              },
              {
                label: "删除确认(危险变体,主按钮与图标转红)",
                node: (
                  <RoleConfirmCard
                    title="确认删除"
                    variant="destructive"
                    nameLabel="名称"
                    nameValue="示例名称"
                    nameMaxLength={DEMO_NAME_MAX}
                    contentLabel="说明"
                    contentValue="这是一段示例说明文本。"
                    contentMaxLength={DEMO_CONTENT_MAX}
                    readOnly
                    confirmText="确认删除"
                    cancelText="取消"
                  />
                ),
              },
            ] satisfies { label: string; node: React.ReactNode }[]
          ).map((row) => (
            <div key={row.label} className="flex flex-col gap-1">
              {row.node}
              <span className="text-xs text-[#9A9AB0]">{row.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-[#1A1A2E]">
          状态陈列 · 控件瞬态
        </h2>
        <div className="flex flex-col gap-4">
          {(
            [
              {
                label: "输入聚焦(静态呈现:主色边框 + 20% 外圈)",
                node: (
                  <span className="flex h-9 w-full items-center rounded-lg border border-[#5B5BD6] px-3 text-sm text-[#1A1A2E] ring-2 ring-[#5B5BD6]/20">
                    示例名称
                  </span>
                ),
              },
              {
                label: "主按钮 Hover(明度降低 8%:#4E4EC4)",
                node: (
                  <span className="flex h-9 w-[120px] items-center justify-center rounded-lg bg-[#4E4EC4] px-4 text-sm font-medium text-white">
                    确认创建
                  </span>
                ),
              },
              {
                label: "主按钮 Active(明度降低 15% + scale 0.96)",
                node: (
                  <span className="flex h-9 w-[120px] scale-[0.96] items-center justify-center rounded-lg bg-[#4646B4] px-4 text-sm font-medium text-white">
                    确认创建
                  </span>
                ),
              },
              {
                label: "主按钮 Disabled(不透明度 0.4 + not-allowed)",
                node: (
                  <span className="flex h-9 w-[120px] cursor-not-allowed items-center justify-center rounded-lg bg-[#5B5BD6] px-4 text-sm font-medium text-white opacity-40">
                    确认创建
                  </span>
                ),
              },
              {
                label: "次按钮 Hover(浅底遮罩 #F3F2FB)",
                node: (
                  <span className="flex h-9 w-[88px] items-center justify-center rounded-lg border border-[#D9D9E3] bg-[#F3F2FB] px-4 text-sm text-[#1A1A2E]">
                    取消
                  </span>
                ),
              },
            ] satisfies { label: string; node: React.ReactNode }[]
          ).map((row) => (
            <div key={row.label} className="flex flex-col gap-1">
              {row.node}
              <span className="text-xs text-[#9A9AB0]">{row.label}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
