"use client";

import { useState } from "react";

import type { ModelConfigView } from "@/feature/model-config/validation";

type UseModelConfigPanelOptions = {
  configs: ModelConfigView[];
  selectedId: string | null;
  onDelete: () => void;
};

export function useModelConfigPanel({
  configs,
  selectedId,
  onDelete,
}: UseModelConfigPanelOptions) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const selected = configs.find((item) => item.id === selectedId) ?? null;
  const isNew = selected === null && selectedId !== null;

  const requestDelete = () => setConfirmingDelete(true);
  const cancelDelete = () => setConfirmingDelete(false);
  const confirmDelete = () => {
    setConfirmingDelete(false);
    onDelete();
  };

  return {
    confirmingDelete,
    isNew,
    requestDelete,
    cancelDelete,
    confirmDelete,
  };
}
