"use client";

import { useState } from "react";

export function useAgentDangerousConfig() {
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState(false);

  return {
    expanded,
    confirming,
    setExpanded,
    setConfirming,
    handleOpenChange: (open: boolean) => setExpanded(open),
    handleTriggerClick: () => {
      if (!expanded) setConfirming(true);
    },
    confirmExpand: () => {
      setConfirming(false);
      setExpanded(true);
    },
    cancelConfirm: () => setConfirming(false),
  };
}
