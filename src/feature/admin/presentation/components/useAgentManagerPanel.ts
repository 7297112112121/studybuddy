"use client";

import { useState } from "react";

export function useAgentManagerPanel() {
  // 预定义添加弹窗开合态(入口钮仅开弹窗,添加动作收口到弹窗内条目)
  const [presetOpen, setPresetOpen] = useState(false);

  return {
    presetOpen,
    openPreset: () => setPresetOpen(true),
    closePreset: () => setPresetOpen(false),
  };
}
