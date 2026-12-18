"use client";

/**
 * 页面背景管理面板(客户端边界,列表+操作+预览三栏):订阅站点背景配置
 * 持有层。左栏候选卡片(内嵌 AppBackground 静态缩略,data-animation=off,
 * transform 包含块把 fixed 背景锁进卡片)、动画有无徽标与当前候选标识,
 * 点击仅本地选中供预览;中栏动画开关与「使用本背景」按钮——两者变更均
 * 走确认弹窗(切换过程页面可能出现短暂卡顿属正常),确认后提交并整页
 * 刷新;右栏整幅预览选中背景。当前候选无动画时动画开关禁用并提示。
 * 装载编排归持有层,失败提示就地呈现。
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
  // 确认弹窗承载的待启用候选(null 即弹窗关)
  const [pendingCandidate, setPendingCandidate] =
    useState<BackgroundCandidate | null>(null);
  // 确认弹窗承载的待切换动画态(null 即弹窗关;与候选启用同弹窗文案)
  const [pendingAnimation, setPendingAnimation] = useState<boolean | null>(
    null,
  );
  // 预览选中候选(本地呈现态;null 即跟随当前配置候选)
  const [viewingCandidate, setViewingCandidate] =
    useState<BackgroundCandidate | null>(null);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  if (store.loading && store.config === null) {
    return <p data-testid="background-loading">{t("loading")}</p>;
  }
  if (store.config === null) {
    return <p data-testid="background-error">{t("loadError")}</p>;
  }

  const selectedCandidate = viewingCandidate ?? store.config.candidate;
  const currentAnimated = ANIMATED_BACKGROUND_CANDIDATES.some(
    (key) => key === store.config?.candidate,
  );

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
    }
  };
  const closeConfirm = () => {
    setPendingCandidate(null);
    setPendingAnimation(null);
  };

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden rounded-xl border border-border bg-card">
      <aside
        data-testid="background-list"
        className="flex w-[280px] shrink-0 flex-col overflow-y-auto border-r border-border"
      >
        <div className="flex flex-1 flex-col gap-4 p-4">
          <h2 className="text-lg font-semibold">{t("title")}</h2>
          <div
            role="group"
            aria-label={t("candidateLabel")}
            className="flex flex-col gap-3"
          >
            {BACKGROUND_CANDIDATES.map((candidate) => {
              const current = store.config?.candidate === candidate;
              const selected = selectedCandidate === candidate;
              const animated = ANIMATED_BACKGROUND_CANDIDATES.some(
                (key) => key === candidate,
              );
              return (
                <button
                  key={candidate}
                  type="button"
                  data-testid={`candidate-${candidate}`}
                  aria-pressed={selected}
                  onClick={() => setViewingCandidate(candidate)}
                  className={`overflow-hidden rounded-xl border text-left transition-colors ${
                    selected
                      ? "border-primary ring-2 ring-primary"
                      : "border-border hover:border-primary/50"
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none relative h-28 w-full"
                    style={{ transform: "translateZ(0)" }}
                  >
                    <AppBackground
                      candidate={candidate}
                      animationEnabled={false}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-sm font-medium">
                        {t(candidate)}
                      </span>
                      <span
                        data-testid={`candidate-animation-${candidate}`}
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          animated
                            ? "bg-primary/10 text-primary"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {animated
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
        </div>
      </aside>
      <section className="flex w-[220px] shrink-0 flex-col gap-4 border-r border-border p-4">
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
        <button
          type="button"
          data-testid="use-background"
          disabled={selectedCandidate === store.config.candidate}
          onClick={() => setPendingCandidate(selectedCandidate)}
          className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t("useThisBackground")}
        </button>
        {store.error !== null && (
          <p data-testid="background-save-error">{t("saveError")}</p>
        )}
      </section>
      <section className="flex min-w-0 flex-1 flex-col">
        <p className="px-4 pt-3 text-xs text-muted-foreground">
          {t("previewLabel")}
        </p>
        <div className="min-h-0 flex-1 p-4 pt-2">
          <div
            aria-hidden="true"
            data-testid="background-preview"
            className="pointer-events-none relative h-full w-full overflow-hidden rounded-xl border border-border"
            style={{ transform: "translateZ(0)" }}
          >
            <AppBackground
              candidate={selectedCandidate}
              animationEnabled={store.config.animationEnabled}
            />
          </div>
        </div>
      </section>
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
    </div>
  );
}
