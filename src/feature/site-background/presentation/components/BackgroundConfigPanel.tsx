"use client";

/**
 * 页面背景管理面板(客户端边界):订阅站点背景配置持有层。候选卡片内嵌
 * AppBackground 静态预览(data-animation=off,transform 包含块把 fixed
 * 背景锁进卡片,复用同一挂接不复制视觉);当前候选 ring 高亮与徽标标识;
 * 点击候选走确认弹窗——切换过程页面可能出现短暂卡顿属正常,确认后切换
 * 并整页刷新;动画开关保持即改即存。装载编排归持有层,失败提示就地呈现。
 */
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import AppBackground from "@/components/AppBackground";
import { Switch } from "@/components/ui/switch";
import {
  ANIMATED_BACKGROUND_CANDIDATES,
  BACKGROUND_CANDIDATES,
  type BackgroundCandidate,
} from "@/config/background";
import { useSiteBackgroundStore } from "@/feature/site-background/presentation/store";

export default function BackgroundConfigPanel() {
  const t = useTranslations("admin.background");
  const store = useSiteBackgroundStore();
  // 装载 action 经选择器订阅取稳定引用:整态订阅的对象随每次 set 更换
  // 身份,直接作 effect 依赖会使装载无限重跑
  const loadConfig = useSiteBackgroundStore((s) => s.loadConfig);
  // 确认弹窗承载的待切换候选(null 即弹窗关)
  const [pendingCandidate, setPendingCandidate] =
    useState<BackgroundCandidate | null>(null);
  // 确认弹窗承载的待切换动画态(null 即弹窗关;与候选切换同弹窗文案)
  const [pendingAnimation, setPendingAnimation] = useState<boolean | null>(
    null,
  );

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  if (store.loading && store.config === null) {
    return <p data-testid="background-loading">{t("loading")}</p>;
  }
  if (store.config === null) {
    return <p data-testid="background-error">{t("loadError")}</p>;
  }

  // 确认切换(候选/动画同弹窗):提交后整页刷新(根布局背景经服务端
  // 配置取值,刷新生效)
  // 当前候选无动画效果时禁用,避免误以为开关对该背景生效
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
    }
  };
  const closeConfirm = () => {
    setPendingCandidate(null);
    setPendingAnimation(null);
  };
  const currentAnimated = ANIMATED_BACKGROUND_CANDIDATES.some(
    (key) => key === store.config?.candidate,
  );

  return (
    <section className="flex flex-col gap-6">
      <h2 className="text-lg font-semibold">{t("title")}</h2>
      <div role="group" aria-label={t("candidateLabel")} className="flex gap-4">
        {BACKGROUND_CANDIDATES.map((candidate) => {
          const current = store.config?.candidate === candidate;
          return (
            <button
              key={candidate}
              type="button"
              data-testid={`candidate-${candidate}`}
              aria-pressed={current}
              onClick={() => setPendingCandidate(candidate)}
              className={`overflow-hidden rounded-xl border text-left transition-colors ${
                current
                  ? "border-primary ring-2 ring-primary"
                  : "border-border hover:border-primary/50"
              }`}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none relative h-28 w-44"
                style={{ transform: "translateZ(0)" }}
              >
                <AppBackground candidate={candidate} animationEnabled={false} />
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-sm font-medium">
                    {t(candidate)}
                  </span>
                  <span
                    data-testid={`candidate-animation-${candidate}`}
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      ANIMATED_BACKGROUND_CANDIDATES.some(
                        (key) => key === candidate,
                      )
                        ? "bg-primary/10 text-primary"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {ANIMATED_BACKGROUND_CANDIDATES.some(
                      (key) => key === candidate,
                    )
                      ? t("animationBadgeOn")
                      : t("animationBadgeOff")}
                  </span>
                </span>
                {current && (
                  <span
                    data-testid={`candidate-current-${candidate}`}
                    className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary"
                  >
                    {t("currentBadge")}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-1">
        <label className="flex items-center gap-3 text-sm">
          <span>{t("animationLabel")}</span>
          <Switch
            data-testid="animation-switch"
            checked={store.config.animationEnabled}
            disabled={!currentAnimated}
            onCheckedChange={(checked) => setPendingAnimation(checked)}
          />
        </label>
        {!currentAnimated && (
          <p
            data-testid="animation-unavailable"
            className="text-xs text-muted-foreground"
          >
            {t("animationUnavailableHint")}
          </p>
        )}
      </div>
      {store.error !== null && (
        <p data-testid="background-save-error">{t("saveError")}</p>
      )}
      <AlertDialog
        open={pendingCandidate !== null || pendingAnimation !== null}
      >
        <AlertDialogContent>
          <AlertDialogTitle>{t("confirmTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("confirmDesc")}</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={closeConfirm}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              data-testid="background-confirm"
              onClick={() => void confirmSwitch()}
            >
              {t("confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
