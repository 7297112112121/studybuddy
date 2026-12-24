"use client";

import { useTranslations } from "next-intl";

import {
  TOOL_CATEGORY_INTERNAL,
  type AdminToolView,
} from "@/feature/tool/validation";

type ToolListRowProps = {
  tool: AdminToolView;
  active: boolean;
  onSelect: (id: string) => void;
};

function CategoryBadge({
  category,
  label,
}: {
  category: string;
  label: string;
}) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
        category === TOOL_CATEGORY_INTERNAL
          ? "bg-muted text-muted-foreground"
          : "bg-primary/10 text-primary"
      }`}
    >
      {label}
    </span>
  );
}

/** 清单行共用形:名+分类徽标+启停状态点;组内成员行缩进复用同形。 */
export default function ToolListRow({
  tool,
  active,
  onSelect,
}: ToolListRowProps) {
  const t = useTranslations("admin");

  return (
    <button
      type="button"
      onClick={() => onSelect(tool.id)}
      className={`flex w-full flex-col gap-1 border-l-2 px-4 py-2.5 text-left transition-colors ${
        active
          ? "border-primary bg-accent"
          : "border-transparent hover:bg-muted active:bg-accent"
      }`}
    >
      <span className="flex items-center gap-2">
        <span className="truncate text-sm font-medium">{tool.name}</span>
        <CategoryBadge
          category={tool.category}
          label={
            tool.category === TOOL_CATEGORY_INTERNAL
              ? t("tools.categoryInternal")
              : t("tools.categoryMcp")
          }
        />
      </span>
      <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <span
          aria-hidden
          className={`h-1.5 w-1.5 rounded-full ${
            tool.enabled ? "bg-emerald-500" : "bg-muted-foreground/40"
          }`}
        />
        {tool.enabled ? t("tools.enabled") : t("tools.disabled")}
      </span>
    </button>
  );
}
