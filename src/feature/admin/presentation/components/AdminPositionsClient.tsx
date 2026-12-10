"use client";

/**
 * 职位管理页客户端边界:store 居中接线——清单取数 effect 调 store action
 * 写自身,面板事件直转 action;清单失败分派走统一失败分支策略(UNAUTHORIZED
 * 跳登录)。
 */
import { useEffect } from "react";
import { useTranslations } from "next-intl";

import { useApiFailureHandler } from "@/share/api/contract";
import { usePositionStore } from "@/feature/position/presentation/store";
import PositionPanel from "@/feature/admin/presentation/components/PositionPanel";

export default function AdminPositionsClient() {
  const t = useTranslations("admin");
  const {
    positions,
    selectedPositionId,
    positionDraft,
    positionSaveError,
    positionDeleting,
    positionDeleteError,
    positionFieldErrors,
    positionsLoadError,
    loadPositions,
    selectPosition,
    createPosition,
    setPositionDraft,
    savePositionDraft,
    discardPositionDraft,
    deletePosition,
  } = usePositionStore();
  const handleApiFailure = useApiFailureHandler();

  useEffect(() => {
    void loadPositions().then((result) => {
      if (!result) return;
      if (!result.ok) {
        void handleApiFailure(result, {
          onFailure: () => {
            // 清单装载失败经 loadError 呈现错误条与重试;错误码细节归
            // 日志留痕(契约切面)
          },
        });
      }
    });
  }, [loadPositions, handleApiFailure]);

  return (
    <PositionPanel
      positions={positions}
      selectedId={selectedPositionId}
      draft={positionDraft}
      saveError={positionSaveError}
      deleting={positionDeleting}
      deleteError={positionDeleteError}
      fieldErrors={new Set(positionFieldErrors)}
      loadError={positionsLoadError}
      onSelect={selectPosition}
      onCreate={() => createPosition(t("pos.create"))}
      onDraftChange={setPositionDraft}
      onSave={() => void savePositionDraft()}
      onDiscard={discardPositionDraft}
      onDelete={() => void deletePosition()}
      onRetry={() => void loadPositions()}
    />
  );
}
