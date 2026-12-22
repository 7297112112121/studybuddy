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
import {
  ANIMATED_BACKGROUND_CANDIDATES,
  BACKGROUND_CANDIDATES,
} from "@/config/background";

import BackgroundCandidateList from "./BackgroundCandidateList";
import BackgroundControls from "./BackgroundControls";
import BackgroundPreview from "./BackgroundPreview";
import { useBackgroundConfigPanel } from "./useBackgroundConfigPanel";

export default function BackgroundConfigPanel() {
  const t = useTranslations("admin.background");
  const {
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
  } = useBackgroundConfigPanel();

  if (store.loading && store.config === null) {
    return <p data-testid="background-loading">{t("loading")}</p>;
  }
  if (store.config === null) {
    return <p data-testid="background-error">{t("loadError")}</p>;
  }

  const selectedCandidate = viewingCandidate ?? store.config.candidate;
  const currentSkin = store.config.skin;
  const currentAnimated = ANIMATED_BACKGROUND_CANDIDATES.some(
    (key) => key === store.config?.candidate,
  );

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden rounded-xl border border-border bg-card">
      <BackgroundCandidateList
        candidates={BACKGROUND_CANDIDATES}
        animatedCandidates={ANIMATED_BACKGROUND_CANDIDATES}
        currentCandidate={store.config.candidate}
        selectedCandidate={selectedCandidate}
        onSelect={setViewingCandidate}
      />
      <BackgroundControls
        animationEnabled={store.config.animationEnabled}
        animationAvailable={currentAnimated}
        applyDisabled={selectedCandidate === store.config.candidate}
        saveFailed={store.error !== null}
        currentSkin={currentSkin}
        onAnimationChange={setPendingAnimation}
        onApply={() => setPendingCandidate(selectedCandidate)}
        onSkinSelect={(skin) => {
          if (skin !== currentSkin) {
            setPendingSkin(skin);
          }
        }}
      />
      <BackgroundPreview
        candidate={selectedCandidate}
        animationEnabled={store.config.animationEnabled}
      />
      <AlertDialog
        open={
          pendingCandidate !== null ||
          pendingAnimation !== null ||
          pendingSkin !== null
        }
      >
        <AlertDialogContent>
          <AlertDialogTitle>
            {pendingSkin !== null ? t("skinConfirmTitle") : t("confirmTitle")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {pendingSkin !== null ? t("skinConfirmDesc") : t("confirmDesc")}
          </AlertDialogDescription>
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
