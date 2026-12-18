"use client";

/**
 * 业务分配面板(三栏组合层):左业务列表(当前仅作业批改,结构可扩展)、
 * 中业务简介与当前绑定状态、右 agent 清单(排除系统预定义,按已发布/
 * 未发布分组);点击已发布 agent 经确认弹窗绑定,成功后绑定视图由 store
 * 写回即时刷新。绑定取数走自带切片 useGradingBindingStore,agent 全清单
 * 经 useAdminAgentsStore(跨页共享持有层,装载幂等)。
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
import { useAdminAgentsStore } from "@/feature/admin/presentation/store";
import type { AdminAgentView } from "@/feature/admin/validation";
import { useGradingBindingStore } from "@/feature/agent-publish/presentation/store";

/** 业务条目注册(当前仅批改一项;扩展新业务在此登记并接绑定通道)。 */
const BUSINESSES = ["grading"] as const;
type BusinessKey = (typeof BUSINESSES)[number];

export default function BusinessAssignPanel() {
  const t = useTranslations("admin.gradingBinding");
  const binding = useGradingBindingStore((s) => s.binding);
  const loadError = useGradingBindingStore((s) => s.loadError);
  const saving = useGradingBindingStore((s) => s.saving);
  const saveError = useGradingBindingStore((s) => s.saveError);
  const loadGradingBinding = useGradingBindingStore(
    (s) => s.loadGradingBinding,
  );
  const setGradingBinding = useGradingBindingStore((s) => s.setGradingBinding);
  // agent 全清单:右栏候选源(排除系统预定义,按发布态分组)
  const agents = useAdminAgentsStore((s) => s.agents);
  const loadAgents = useAdminAgentsStore((s) => s.loadAgents);
  const [selectedBusiness, setSelectedBusiness] =
    useState<BusinessKey>("grading");
  // 确认弹窗承载的待绑定 agent id(null 即弹窗关)
  const [pendingId, setPendingId] = useState<string | null>(null);

  // 装载编排(同既有区段先例):挂载即装载,失败条承载重试
  useEffect(() => {
    void loadGradingBinding();
  }, [loadGradingBinding]);
  useEffect(() => {
    void loadAgents();
  }, [loadAgents]);

  const candidates = agents.filter((agent) => agent.isPreset !== true);
  const publishedList = candidates.filter((agent) => agent.published !== false);
  const unpublishedList = candidates.filter(
    (agent) => agent.published === false,
  );
  const boundAgentId =
    binding?.state === "bound" || binding?.state === "invalid"
      ? binding.agentId
      : null;
  const pendingAgent = agents.find((agent) => agent.id === pendingId);

  const renderAgentItem = (agent: AdminAgentView, bindable: boolean) => (
    <li key={agent.id}>
      <button
        type="button"
        disabled={saving || !bindable}
        title={bindable ? undefined : t("unpublishedHint")}
        data-testid={`business-agent-${agent.id}`}
        onClick={() => setPendingId(agent.id)}
        className={`flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-xs transition-colors ${
          bindable
            ? "border-border hover:bg-accent"
            : "cursor-not-allowed border-border bg-muted/40 text-muted-foreground opacity-70"
        }`}
      >
        {/* 单选指示:圆圈填充即当前绑定(agent 选中态随绑定写回即时切换) */}
        <span
          aria-hidden
          data-testid={`business-radio-${agent.id}`}
          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
            boundAgentId === agent.id
              ? "border-primary"
              : "border-muted-foreground/40"
          }`}
        >
          {boundAgentId === agent.id && (
            <span className="h-2 w-2 rounded-full bg-primary" />
          )}
        </span>
        <span className="truncate">{agent.name}</span>
      </button>
    </li>
  );

  return (
    <div className="flex h-full min-h-0" data-testid="business-assign-panel">
      {/* 左栏:业务列表 */}
      <aside className="flex w-[240px] shrink-0 flex-col border-r border-border">
        <div className="border-b border-border px-4 py-3 text-sm font-semibold">
          {t("businessList")}
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {BUSINESSES.map((key) => (
            <button
              key={key}
              type="button"
              data-testid={`business-item-${key}`}
              onClick={() => setSelectedBusiness(key)}
              className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                selectedBusiness === key
                  ? "border-primary bg-accent"
                  : "border-transparent hover:bg-muted"
              }`}
            >
              {t("businessName")}
            </button>
          ))}
        </div>
      </aside>
      {/* 中栏:业务简介(绑定状态由右栏 agent 选中态承载) */}
      <section className="flex min-w-0 flex-1 flex-col border-r border-border">
        <div className="border-b border-border px-4 py-3 text-sm font-semibold">
          {t("introTitle")}
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">
          <p className="text-sm text-muted-foreground">{t("businessDesc")}</p>
          {loadError ? (
            <div
              role="alert"
              data-testid="business-load-error"
              className="mt-6 flex items-center gap-2"
            >
              <span className="text-xs text-destructive">
                {t("loadFailed")}
              </span>
              <button
                type="button"
                onClick={() => void loadGradingBinding()}
                className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive"
              >
                {t("retry")}
              </button>
            </div>
          ) : null}
          {saveError ? (
            <p
              role="alert"
              className="mt-6 text-xs text-destructive"
              data-testid="business-save-error"
            >
              {t("saveFailed")}
            </p>
          ) : null}
        </div>
      </section>
      {/* 右栏:agent 清单(排除系统预定义,按发布态分组) */}
      <section className="flex w-[340px] shrink-0 flex-col">
        <div className="border-b border-border px-4 py-3 text-sm font-semibold">
          {t("agentList")}
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-3">
          {/* 绑定目标不在候选清单(预定义实例或已删 agent)时,顶部追加
              只读选中条目,保证绑定结果始终在右栏可见 */}
          {boundAgentId !== null &&
          !candidates.some((agent) => agent.id === boundAgentId) ? (
            <div className="mb-3" data-testid="business-bound-preset">
              <button
                type="button"
                disabled
                className="flex w-full cursor-not-allowed items-center gap-2 rounded-md border border-border bg-muted/40 px-2 py-1.5 text-left text-xs text-muted-foreground"
              >
                <span
                  aria-hidden
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-primary"
                >
                  <span className="h-2 w-2 rounded-full bg-primary" />
                </span>
                <span className="truncate">
                  {binding?.state === "bound" || binding?.state === "invalid"
                    ? (binding.agentName ?? t("agentMissing"))
                    : ""}
                </span>
              </button>
            </div>
          ) : null}
          {candidates.length === 0 ? (
            <p
              className="px-1 py-6 text-center text-xs text-muted-foreground"
              data-testid="business-agents-empty"
            >
              {t("emptyAgents")}
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              <div data-testid="business-agents-published">
                <p className="mb-1.5 px-1 text-xs font-medium text-muted-foreground">
                  {t("publishedGroup")}({publishedList.length})
                </p>
                {publishedList.length > 0 ? (
                  <ul className="space-y-1">
                    {publishedList.map((agent) => renderAgentItem(agent, true))}
                  </ul>
                ) : (
                  <p className="px-1 text-xs text-muted-foreground">
                    {t("unpublishedHint")}
                  </p>
                )}
              </div>
              {unpublishedList.length > 0 ? (
                <div data-testid="business-agents-unpublished">
                  <p className="mb-1.5 px-1 text-xs font-medium text-muted-foreground">
                    {t("unpublishedGroup")}({unpublishedList.length})
                  </p>
                  <ul className="space-y-1">
                    {unpublishedList.map((agent) =>
                      renderAgentItem(agent, false),
                    )}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>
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
