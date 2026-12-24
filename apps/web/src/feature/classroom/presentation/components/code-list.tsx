"use client";

/**
 * 代码列表:名下课堂代码清单(名称维度),点选切换发起与选中态呈现。
 * 纯展示组件,切换编排归 store(经组合层回调注入)。
 */
import { useTranslations } from "next-intl";

import type { ClassroomCodeListItem } from "@/feature/classroom/validation";

type CodeListProps = {
  codes: ClassroomCodeListItem[];
  selectedId: string | null;
  onSelect: (codeId: string) => void;
};

export function CodeList({ codes, selectedId, onSelect }: CodeListProps) {
  const t = useTranslations("classroom.list");

  return (
    <nav
      data-testid="code-list"
      role="listbox"
      aria-label={t("label")}
      className="flex flex-col gap-1 overflow-y-auto"
    >
      {codes.map((code) => (
        <button
          key={code.id}
          type="button"
          role="option"
          data-testid={`code-item-${code.id}`}
          aria-selected={code.id === selectedId}
          onClick={() => onSelect(code.id)}
          className={
            code.id === selectedId
              ? "rounded-lg bg-muted px-3 py-2 text-left text-sm font-medium text-foreground"
              : "rounded-lg px-3 py-2 text-left text-sm text-muted-foreground hover:bg-muted/60"
          }
        >
          {code.name}
        </button>
      ))}
    </nav>
  );
}
