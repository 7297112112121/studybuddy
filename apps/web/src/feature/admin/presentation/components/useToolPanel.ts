"use client";

import { useState } from "react";

import type { AdminToolView } from "@/feature/tool/validation";

type UseToolPanelOptions = {
  tools: AdminToolView[];
  selectedId: string | null;
};

export function useToolPanel({ tools, selectedId }: UseToolPanelOptions) {
  const selected = tools.find((tool) => tool.id === selectedId) ?? null;
  const isNew = selected === null && selectedId !== null;
  // 组折叠态(本地呈现词汇):默认展开,组头点击切换,组级开关不受影响
  const [collapsedKeys, setCollapsedKeys] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const toggleCollapsed = (groupKey: string) =>
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) {
        next.delete(groupKey);
      } else {
        next.add(groupKey);
      }
      return next;
    });

  return { selected, isNew, collapsedKeys, toggleCollapsed };
}
