"use client";

/**
 * 空态引导:草稿记录不存在时的引导文案,编辑器直开形态——无点击门槛、
 * 无按钮(AC-1/D-04);不拦截编辑区交互。
 */
import { useTranslations } from "next-intl";

export function DraftEmptyHint() {
  const t = useTranslations("classroom.empty");

  return (
    <div className="pointer-events-none absolute inset-x-0 top-14 z-10 flex justify-center">
      <span
        data-testid="draft-empty-hint"
        className="rounded-lg bg-muted/80 px-4 py-2 text-sm text-muted-foreground"
      >
        {t("hint")}
      </span>
    </div>
  );
}
