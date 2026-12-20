"use client";

/** 工作台卡片壳(纯展示):标题 + 上移/下移/移除操作 + 内容区。 */
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import type { WorkbenchCardProps } from "./contracts";

export default function WorkbenchCard({
  cardType,
  title,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onRemove,
  children,
}: WorkbenchCardProps) {
  const t = useTranslations("workbench.card");

  return (
    <section
      data-testid={`workbench-card-${cardType}`}
      className="rounded-2xl border border-border bg-muted/40 p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!canMoveUp}
            onClick={onMoveUp}
          >
            {t("moveUp")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!canMoveDown}
            onClick={onMoveDown}
          >
            {t("moveDown")}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
            {t("remove")}
          </Button>
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}
