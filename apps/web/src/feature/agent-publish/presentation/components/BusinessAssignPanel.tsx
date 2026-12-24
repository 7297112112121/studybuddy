"use client";

/**
 * 业务分配面板(三栏组合层):左业务列表(当前仅作业批改,结构可扩展)、
 * 中业务简介、右 agent 清单(全部 agent 按已发布/未发布分组,单选形态);
 * 管理员点击已发布组内任意 agent(含预定义实例)经确认弹窗绑定,绑定
 * agent 即选中态,成功后绑定视图由 store 写回即时切换。绑定取数走自带
 * 切片 useGradingBindingStore,agent 全清单经 useAdminAgentsStore(跨页
 * 共享持有层,装载幂等)。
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

import AgentListColumn from "./AgentListColumn";
import BusinessIntroColumn from "./BusinessIntroColumn";
import BusinessListColumn from "./BusinessListColumn";
import { useBusinessAssignPanel } from "./useBusinessAssignPanel";

export default function BusinessAssignPanel() {
  const t = useTranslations("admin.gradingBinding");
  const {
    agents,
    loadError,
    saving,
    saveError,
    loadGradingBinding,
    setGradingBinding,
    selectedBusiness,
    setSelectedBusiness,
    pendingId,
    setPendingId,
    boundAgentId,
    pendingAgent,
  } = useBusinessAssignPanel();

  return (
    <div className="flex h-full min-h-0" data-testid="business-assign-panel">
      {/* 左栏:业务列表 */}
      <BusinessListColumn
        selectedBusiness={selectedBusiness}
        onSelect={setSelectedBusiness}
      />
      {/* 中栏:业务简介(绑定状态由右栏 agent 选中态承载) */}
      <BusinessIntroColumn
        loadError={Boolean(loadError)}
        saveError={Boolean(saveError)}
        onRetry={() => void loadGradingBinding()}
      />
      {/* 右栏:agent 清单(排除系统预定义,按发布态分组) */}
      <AgentListColumn
        agents={agents}
        saving={saving}
        boundAgentId={boundAgentId}
        onSelect={setPendingId}
      />
      <AlertDialog open={pendingId !== null}>
        <AlertDialogContent>
          <AlertDialogTitle>{t("confirmTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("confirmDesc", { name: pendingAgent?.name ?? "" })}
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingId(null)}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              data-testid="business-binding-confirm"
              disabled={saving}
              onClick={() => {
                if (pendingId !== null) {
                  void setGradingBinding(pendingId);
                }
                setPendingId(null);
              }}
            >
              {t("confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
