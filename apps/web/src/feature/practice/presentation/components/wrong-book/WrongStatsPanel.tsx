/** 薄弱点分布面板(AXY-47):章节+计数降序列表(列表式,D-02),纯展示。 */
"use client";

import { useTranslations } from "next-intl";

import type { PracticeWrongStatsItem } from "@/feature/practice/validation";

type Props = {
  items: PracticeWrongStatsItem[];
};

export default function WrongStatsPanel({ items }: Props) {
  const t = useTranslations("practice.wrongBook");
  return (
    <ul className="flex flex-col gap-2" data-testid="wrong-stats-list">
      {items.map((item) => (
        <li
          key={item.chapter}
          className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm text-foreground"
          data-testid="wrong-stats-item"
        >
          <span className="truncate">{item.chapter}</span>
          <span className="ml-2 flex-none text-xs text-muted-foreground">
            {t("statsCount", { count: item.count })}
          </span>
        </li>
      ))}
    </ul>
  );
}
