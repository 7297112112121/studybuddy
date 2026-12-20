"use client";

import { useEffect, useState } from "react";

import { usePlanStore } from "@/feature/plan/presentation/store";

type UsePlanViewOptions = {
  planId: string | null;
};

export function usePlanView({ planId }: UsePlanViewOptions) {
  const plans = usePlanStore((s) => s.plans);
  const planEntries = usePlanStore((s) => s.planEntries);
  const loadError = usePlanStore((s) => s.loadError);
  const collectCandidates = usePlanStore((s) => s.collectCandidates);
  const collectLoading = usePlanStore((s) => s.collectLoading);
  const loadPlans = usePlanStore((s) => s.loadPlans);
  const load = usePlanStore((s) => s.load);
  const createPlan = usePlanStore((s) => s.createPlan);
  const renamePlan = usePlanStore((s) => s.renamePlan);
  const deletePlan = usePlanStore((s) => s.deletePlan);
  const collectEntry = usePlanStore((s) => s.collectEntry);
  const removePlanEntry = usePlanStore((s) => s.removePlanEntry);
  const loadCollectCandidates = usePlanStore((s) => s.loadCollectCandidates);
  const [collectOpen, setCollectOpen] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createDraft, setCreateDraft] = useState("");
  const [creatingPlan, setCreatingPlan] = useState(false);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  useEffect(() => {
    if (planId !== null) void load(planId);
  }, [planId, load]);

  const openCollect = (): void => {
    setCollectOpen(true);
    void loadCollectCandidates();
  };

  const openCreate = (): void => {
    setCreating(true);
    setCreateDraft("");
  };

  const handleCreateConfirm = async (): Promise<void> => {
    const name = createDraft.trim();
    if (name === "" || creatingPlan) return;
    setCreatingPlan(true);
    try {
      await createPlan({ name });
      setCreating(false);
      setCreateDraft("");
    } finally {
      setCreatingPlan(false);
    }
  };

  const handleRemoveEntry = async (entryId: string): Promise<void> => {
    if (planId === null || removingId !== null) return;
    setRemovingId(entryId);
    try {
      await removePlanEntry(planId, entryId);
    } finally {
      setRemovingId(null);
    }
  };

  return {
    plans,
    planEntries,
    loadError,
    collectCandidates,
    collectLoading,
    load,
    renamePlan,
    deletePlan,
    collectEntry,
    collectOpen,
    setCollectOpen,
    removingId,
    creating,
    setCreating,
    createDraft,
    setCreateDraft,
    creatingPlan,
    openCollect,
    openCreate,
    handleCreateConfirm,
    handleRemoveEntry,
  };
}
