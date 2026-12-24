"use client";

import { useEffect, useState } from "react";

import type { BackgroundCandidate } from "@/config/background";
import type { Skin } from "@/config/skin";
import { useSiteBackgroundStore } from "@/feature/site-background/presentation/store";

export function useBackgroundConfigPanel() {
  const store = useSiteBackgroundStore();
  // 装载 action 经选择器订阅取稳定引用:整态订阅的对象随每次 set 更换
  // 身份,直接作 effect 依赖会使装载无限重跑
  const loadConfig = useSiteBackgroundStore((s) => s.loadConfig);
  // 确认弹窗承载的待启用候选(null 即弹窗关)
  const [pendingCandidate, setPendingCandidate] =
    useState<BackgroundCandidate | null>(null);
  // 确认弹窗承载的待切换动画态(null 即弹窗关;与候选启用同弹窗文案)
  const [pendingAnimation, setPendingAnimation] = useState<boolean | null>(
    null,
  );
  // 确认弹窗承载的待切换界面风格(null 即弹窗关)
  const [pendingSkin, setPendingSkin] = useState<Skin | null>(null);
  // 预览选中候选(本地呈现态;null 即跟随当前配置候选)
  const [viewingCandidate, setViewingCandidate] =
    useState<BackgroundCandidate | null>(null);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  // 确认执行(启用背景/切换动画同弹窗):提交后整页刷新(根布局背景经
  // 服务端配置取值,刷新生效)
  const confirmSwitch = async () => {
    if (pendingCandidate !== null) {
      const candidate = pendingCandidate;
      setPendingCandidate(null);
      await store.updateCandidate(candidate);
      window.location.reload();
      return;
    }
    if (pendingAnimation !== null) {
      const enabled = pendingAnimation;
      setPendingAnimation(null);
      await store.updateAnimationEnabled(enabled);
      if (useSiteBackgroundStore.getState().error === null) {
        window.location.reload();
      }
      return;
    }
    if (pendingSkin !== null) {
      const skin = pendingSkin;
      setPendingSkin(null);
      await store.updateSkin(skin);
      if (useSiteBackgroundStore.getState().error === null) {
        window.location.reload();
      }
    }
  };
  const closeConfirm = () => {
    setPendingCandidate(null);
    setPendingAnimation(null);
    setPendingSkin(null);
  };

  return {
    store,
    pendingCandidate,
    pendingAnimation,
    pendingSkin,
    viewingCandidate,
    setPendingCandidate,
    setPendingAnimation,
    setPendingSkin,
    setViewingCandidate,
    confirmSwitch,
    closeConfirm,
  };
}
