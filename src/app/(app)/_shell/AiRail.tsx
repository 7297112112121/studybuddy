/**
 * AI 功能全局侧栏占位（全局应用壳右栏）：lg 起定宽 360px 常驻、sticky
 * 供高，以下断点隐藏；AI 接线轮填实对话面板，骨架阶段仅区域占位。
 */
import { useTranslations } from "next-intl";

export default function AiRail() {
  const t = useTranslations("shell.ai");

  return (
    <aside
      data-testid="ai-rail"
      className="sticky top-0 hidden h-screen w-[360px] shrink-0 flex-col border-l border-border bg-muted/40 p-4 lg:flex"
    >
      <span className="text-sm text-muted-foreground">{t("placeholder")}</span>
    </aside>
  );
}
