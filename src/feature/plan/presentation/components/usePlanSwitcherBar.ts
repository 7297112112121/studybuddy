"use client";

import { useState } from "react";

type UsePlanSwitcherBarOptions = {
  onRename: (planId: string, name: string) => void;
  onDelete: (planId: string) => void;
};

export function usePlanSwitcherBar({
  onRename,
  onDelete,
}: UsePlanSwitcherBarOptions) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const startRename = (planId: string, name: string) => {
    setRenamingId(planId);
    setRenameDraft(name);
  };
  const confirmRename = () => {
    if (renamingId !== null) onRename(renamingId, renameDraft);
    setRenamingId(null);
  };
  const closeDelete = () => setDeletingId(null);
  const confirmDelete = () => {
    if (deletingId !== null) onDelete(deletingId);
    setDeletingId(null);
  };

  return {
    renamingId,
    renameDraft,
    setRenameDraft,
    startRename,
    confirmRename,
    deletingId,
    setDeletingId,
    closeDelete,
    confirmDelete,
  };
}
