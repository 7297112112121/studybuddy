"use client";

/**
 * 上下文用量按钮与气泡(USER-1):输入区图标按钮,点击弹出当前会话累计
 * 消耗气泡——百分比进度条 + 已使用/上限;未配上限只呈已用数值与「—」,
 * 无进度条(BR-2);占用超 80% 进度条转警示色(BR-3)。纯展示件,数值
 * 经 props 注入,格式化纯函数内聚。
 */
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Gauge } from "lucide-react";

/** 警示阈值(BR-3):占用比例超过 80% 转警示色。 */
const WARNING_RATIO = 80;

/** token 数展示折算:千位以下原值,千位以上折 K 保留一位小数。 */
function formatTokens(value: number): string {
  if (value < 1000) return String(value);
  return `${(value / 1000).toFixed(1)}K`;
}

/** 占用比例(百分数,无上限或上限非正回 null)。 */
function usageRatio(
  usedTokens: number,
  contextLimit: number | null,
): number | null {
  if (contextLimit === null || contextLimit <= 0) return null;
  return (usedTokens / contextLimit) * 100;
}

type Props = {
  usedTokens: number;
  contextLimit: number | null;
};

export default function ChatContextUsageButton({
  usedTokens,
  contextLimit,
}: Props) {
  const t = useTranslations("chat");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const ratio = usageRatio(usedTokens, contextLimit);
  const warning = ratio !== null && ratio > WARNING_RATIO;

  // 气泡打开时监听外点关闭;随开合挂卸,关闭态零监听
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-label={t("contextUsage.button")}
        title={t("contextUsage.button")}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="shrink-0 rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:scale-95"
      >
        <Gauge className="size-4" aria-hidden />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={t("contextUsage.title")}
          className="absolute bottom-full left-0 z-10 mb-2 w-64 rounded-xl border border-border bg-card p-3 shadow-[0_4px_16px_rgba(0,0,0,0.12)]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-foreground">
              {t("contextUsage.title")}
            </span>
            <span className="text-xs font-medium text-foreground">
              {ratio === null ? "—" : `${ratio.toFixed(1)}%`}
            </span>
          </div>
          {ratio !== null && (
            <div
              className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, Math.round(ratio))}
            >
              <div
                className={`h-full rounded-full transition-colors ${
                  warning ? "bg-[#FF7D00]" : "bg-primary"
                }`}
                style={{ width: `${Math.min(100, ratio)}%` }}
              />
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            {contextLimit !== null && ratio !== null
              ? t("contextUsage.usedOfLimit", {
                  used: formatTokens(usedTokens),
                  limit: formatTokens(contextLimit),
                })
              : t("contextUsage.used", { used: formatTokens(usedTokens) })}
          </p>
        </div>
      )}
    </div>
  );
}
