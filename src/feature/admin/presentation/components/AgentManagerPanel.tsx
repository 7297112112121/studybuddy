"use client";

/**
 * Agent 管理主从面板(组合层):左清单列 + 右编辑区;编辑区装配
 * AgentConfigForm(基础/调优平铺 + 高危折叠区),未保存改动以条提示与
 * 字段高亮自证,不再设对比视图。(AXY-31:新建与删除入口恢复——
 * 创建经 AgentCreateDialog 一步填全,删除经确认弹窗随链级联。)
 */
import { useState } from "react";
import { useTranslations } from "next-intl";

import type { AdminAgentView } from "@/feature/admin/validation";
import type { AdminToolView } from "@/feature/tool/validation";
import type { ModelConfigView } from "@/feature/model-config/validation";
import { diffFieldKeys } from "@/feature/admin/domain/agent-config";
import { AI_ERROR } from "@/share/ai/error";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import AgentConfigForm from "./AgentConfigForm";
import AgentCreateDialog from "./AgentCreateDialog";
import DispatchSection from "./DispatchSection";
import DispatchDialog from "./DispatchDialog";
import { PresetAddDialog } from "@/feature/preset-agent";

export type AdminAgentItem = AdminAgentView;

type AgentManagerPanelProps = {
  agents: AdminAgentItem[];
  /** 平台模型配置清单(绑定模型下拉源)。 */
  modelConfigs: ModelConfigView[];
  /** 平台工具清单(工具区段复选源)。 */
  tools: AdminToolView[];
  /** 选中工具 id 集合(整组替换草稿)。 */
  agentToolIds: ReadonlySet<string>;
  selectedId: string | null;
  /** 编辑草稿:选中项还原,整表单受控。 */
  draft: AdminAgentView | null;
  saveError: boolean;
  /** 校验失败字段键集合:保存拦截就地呈现。 */
  fieldErrors: ReadonlySet<string>;
  loadError: boolean;
  onSelect: (id: string) => void;
  onDraftChange: (draft: AdminAgentView) => void;
  /** 工具复选勾选/取消(草稿写回)。 */
  onToggleTool: (toolId: string, checked: boolean) => void;
  onSave: () => void;
  onDiscard: () => void;
  onRetry: () => void;
  /** 预定义添加后刷新 agent 清单(新实例入系统预定义分组)。 */
  onReloadAgents: () => void;
  /** 发布/取消发布请求在途:弹窗确认钮禁用防双发。 */
  publishing: boolean;
  /** 发布操作失败标记:风险弹窗内呈现失败条。 */
  publishError: boolean;
  /** 发布操作失败错误码:MODEL_MISSING 呈现先绑模型指引,其余归一笼统失败。 */
  publishErrorCode: string | null;
  /** 风险弹窗承载的待变更发布态(true=发布/false=取消;null 即弹窗关)。 */
  pendingPublish: boolean | null;
  /** 发起发布/取消发布(风险弹窗开合入口,目标态直传)。 */
  onTogglePublish: (published: boolean) => void;
  /** 确认风险弹窗(确认钮直转,store 落定)。 */
  onConfirmPublish: () => void;
  /** 取消风险弹窗:状态不变。 */
  onCancelPublish: () => void;
  /** 新建弹窗开合态(true=弹窗开)。 */
  createOpen: boolean;
  /** 创建请求在途:确认钮禁用防双发。 */
  creating: boolean;
  /** 创建失败标记:新建弹窗内呈现失败条。 */
  createError: boolean;
  /** 打开新建弹窗。 */
  onCreate: () => void;
  /** 提交新建(载荷经弹窗上抛,store 落定)。 */
  onCreateSubmit: (input: {
    name: string;
    systemPrompt?: string;
    modelConfigId?: string;
  }) => void;
  /** 取消新建:弹窗关,状态不变。 */
  onCancelCreate: () => void;
  /** 风险弹窗承载的待删除 agent id(null 即弹窗关)。 */
  pendingDeleteId: string | null;
  /** 删除请求在途:确认钮禁用防双发。 */
  deleting: boolean;
  /** 删除操作失败标记:确认弹窗内呈现失败条。 */
  deleteError: boolean;
  /** 发起删除(确认弹窗开合入口)。 */
  onDeleteAgent: (agentId: string) => void;
  /** 确认删除(确认钮直转,store 落定)。 */
  onConfirmDelete: () => void;
  /** 取消删除:状态不变。 */
  onCancelDelete: () => void;
  /** 投送区段(AXY-32):规则清单与开合态。 */
  dispatchRules: import("@/feature/dispatch/validation").DispatchRuleView[];
  dispatchLoadError: boolean;
  dispatchCreateOpen: boolean;
  dispatchCreating: boolean;
  dispatchError: boolean;
  pendingDispatchToggle: { ruleId: string; enabled: boolean } | null;
  dispatchToggling: boolean;
  dispatchToggleError: boolean;
  pendingDispatchDeleteId: string | null;
  dispatchDeleting: boolean;
  dispatchDeleteError: boolean;
  onLoadDispatchRulesRetry: () => void;
  onCreateDispatch: () => void;
  onSubmitDispatchCreate: (input: {
    scheduleSpec: import("@/feature/dispatch/validation").DispatchScheduleSpec;
    actionType: import("@/feature/dispatch/validation").DispatchActionType;
    contentText: string;
    enabled: boolean;
  }) => void;
  onCancelDispatchCreate: () => void;
  onToggleDispatchRequest: (ruleId: string, enabled: boolean) => void;
  onConfirmDispatchToggle: () => void;
  onCancelDispatchToggle: () => void;
  onDeleteDispatchRequest: (ruleId: string) => void;
  onConfirmDispatchDelete: () => void;
  onCancelDispatchDelete: () => void;
};

export default function AgentManagerPanel(props: AgentManagerPanelProps) {
  const t = useTranslations("admin");
  // 预定义添加弹窗开合态(入口钮仅开弹窗,添加动作收口到弹窗内条目)
  const [presetOpen, setPresetOpen] = useState(false);
  const selected =
    props.agents.find((agent) => agent.id === props.selectedId) ?? null;
  const draft = props.draft;
  const modified =
    selected != null &&
    draft != null &&
    diffFieldKeys(selected, draft).length > 0;
  // 清单分类(按来源):系统预定义实例与管理员自建 agent 各成一组
  const presetAgents = props.agents.filter((agent) => agent.isPreset === true);
  const adminAgents = props.agents.filter((agent) => agent.isPreset !== true);

  // 条目头像取色板:id 字符码求和稳定取色(同名同色,刷新不变)
  const AVATAR_COLOR_POOL = [
    "bg-cyan-500/15 text-cyan-600 dark:text-cyan-300",
    "bg-violet-500/15 text-violet-600 dark:text-violet-300",
    "bg-orange-500/15 text-orange-600 dark:text-orange-300",
    "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
    "bg-pink-500/15 text-pink-600 dark:text-pink-300",
    "bg-blue-500/15 text-blue-600 dark:text-blue-300",
  ];
  const avatarColorOf = (id: string) =>
    AVATAR_COLOR_POOL[
      [...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) %
        AVATAR_COLOR_POOL.length
    ];

  const renderAgentRow = (agent: AdminAgentView) => {
    const active = agent.id === props.selectedId;
    const published = agent.published !== false;
    // 条目右角日期(MM-DD);空/不可解析不呈现(未持久占位行)
    const date = new Date(agent.createdAt);
    const rowDate =
      agent.createdAt && !Number.isNaN(date.getTime())
        ? `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
        : null;
    return (
      <button
        key={agent.id}
        type="button"
        onClick={() => props.onSelect(agent.id)}
        className={`mx-2 flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
          active ? "bg-accent" : "hover:bg-muted active:bg-accent"
        }`}
      >
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${avatarColorOf(agent.id)}`}
        >
          {agent.name.slice(0, 1)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-sm font-medium">{agent.name}</span>
          <span className="line-clamp-2 text-[11px] leading-4 text-muted-foreground">
            {agent.systemPrompt}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1.5">
          {rowDate != null && (
            <span className="text-[10px] text-muted-foreground">{rowDate}</span>
          )}
          <span
            data-testid={`agent-status-${agent.id}`}
            title={published ? t("panel.published") : t("panel.unpublished")}
            className={`h-2 w-2 rounded-full ${
              published ? "bg-emerald-500" : "bg-red-500"
            }`}
          />
        </span>
      </button>
    );
  };

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden rounded-xl border border-border bg-card">
      <aside className="flex w-[280px] shrink-0 flex-col border-r border-border">
        <div className="flex gap-2 border-b border-border px-3 py-2">
          <button
            type="button"
            onClick={props.onCreate}
            className="h-8 flex-1 rounded-lg border border-primary/50 px-2 text-sm text-primary transition-colors hover:bg-primary/10 active:bg-primary/15"
          >
            {t("panel.create")}
          </button>
          <button
            type="button"
            onClick={() => setPresetOpen(true)}
            data-testid="open-preset-dialog"
            className="h-8 flex-1 rounded-lg border border-primary/50 px-2 text-sm text-primary transition-colors hover:bg-primary/10 active:bg-primary/15"
          >
            {t("panel.addPreset")}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto pb-2" data-testid="agent-list">
          {props.loadError ? (
            <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
              <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span aria-hidden>⚠</span>
                <span>{t("panel.loadFailed")}</span>
                <button
                  type="button"
                  onClick={props.onRetry}
                  className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 active:scale-95"
                >
                  {t("panel.retry")}
                </button>
              </div>
            </div>
          ) : props.agents.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">
              {t("panel.emptyList")}
            </p>
          ) : (
            <>
              <div data-testid="agent-group-preset">
                <p className="px-4 pt-3 pb-1 text-xs font-medium text-muted-foreground">
                  {t("panel.presetGroup")}({presetAgents.length})
                </p>
                {presetAgents.map(renderAgentRow)}
              </div>
              <div data-testid="agent-group-admin">
                <p className="px-4 pt-3 pb-1 text-xs font-medium text-muted-foreground">
                  {t("panel.adminGroup")}({adminAgents.length})
                </p>
                {adminAgents.map(renderAgentRow)}
              </div>
            </>
          )}
        </div>
      </aside>
      {/* 预定义添加弹窗:装载/添加事件内聚弹窗组件,添加后刷新 agent 清单 */}
      <PresetAddDialog
        open={presetOpen}
        onClose={() => setPresetOpen(false)}
        onAdded={() => props.onReloadAgents()}
      />
      <section className="flex min-w-0 flex-1 flex-col">
        {selected == null || draft == null ? (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            {t("panel.emptyDetail")}
          </div>
        ) : (
          <>
            {modified && (
              <div className="flex items-center justify-between gap-2 border-b border-border bg-primary/5 px-4 py-2 text-xs text-primary">
                <span>{t("panel.unsaved")}</span>
                {selected.editable && (
                  <button
                    type="button"
                    onClick={props.onDiscard}
                    className="transition-colors hover:underline"
                  >
                    {t("panel.discard")}
                  </button>
                )}
              </div>
            )}
            <div className="flex min-h-0 flex-1 flex-col px-4 py-4">
              <AgentConfigForm
                draft={draft}
                modelConfigs={props.modelConfigs}
                tools={props.tools}
                agentToolIds={props.agentToolIds}
                modifiedFields={
                  modified
                    ? new Set(diffFieldKeys(selected, draft))
                    : new Set<string>()
                }
                fieldErrors={props.fieldErrors}
                disabled={!selected.editable}
                isPreset={selected.isPreset === true}
                onDraftChange={props.onDraftChange}
                onToggleTool={props.onToggleTool}
              />
              {selected.createdAt !== "" && (
                <DispatchSection
                  rules={props.dispatchRules}
                  agentPublished={selected.published !== false}
                  createOpen={props.dispatchCreateOpen}
                  creating={props.dispatchCreating}
                  createError={props.dispatchError}
                  pendingToggle={props.pendingDispatchToggle}
                  pendingDeleteId={props.pendingDispatchDeleteId}
                  loadError={props.dispatchLoadError}
                  onRetry={props.onLoadDispatchRulesRetry}
                  onCreate={props.onCreateDispatch}
                  onCancelCreate={props.onCancelDispatchCreate}
                  onSubmitCreate={props.onSubmitDispatchCreate}
                  onToggleRequest={props.onToggleDispatchRequest}
                  onConfirmToggle={props.onConfirmDispatchToggle}
                  onCancelToggle={props.onCancelDispatchToggle}
                  onDeleteRequest={props.onDeleteDispatchRequest}
                  onConfirmDelete={props.onConfirmDispatchDelete}
                  onCancelDelete={props.onCancelDispatchDelete}
                />
              )}
            </div>
            {selected.editable && (
              <div className="flex flex-col gap-2 border-t border-border px-4 py-4">
                {props.saveError && (
                  <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    <span aria-hidden>⚠</span>
                    <span>{t("panel.saveFailed")}</span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={props.onSave}
                    className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
                  >
                    {t("panel.save")}
                  </button>
                  <button
                    type="button"
                    onClick={props.onDiscard}
                    className="h-9 rounded-lg border border-border px-4 text-sm text-muted-foreground transition-colors hover:bg-muted active:bg-accent"
                  >
                    {t("panel.discard")}
                  </button>
                  {/* 发布/取消发布仅对持久项开放:未持久占位无服务端资源 */}
                  {selected.createdAt !== "" && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          props.onTogglePublish(selected.published === false)
                        }
                        className="h-9 rounded-lg border border-primary/50 px-4 text-sm text-primary transition-colors hover:bg-primary/10 active:bg-primary/15"
                      >
                        {selected.published === false
                          ? t("panel.publish")
                          : t("panel.unpublish")}
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onDeleteAgent(selected.id)}
                        className="h-9 rounded-lg border border-destructive/50 px-4 text-sm text-destructive transition-colors hover:bg-destructive/10 active:bg-destructive/15"
                      >
                        {t("panel.delete")}
                      </button>
                    </>
                  )}
                </div>
                <AlertDialog
                  open={props.pendingPublish !== null}
                  onOpenChange={(nextOpen) => {
                    if (!nextOpen) props.onCancelPublish();
                  }}
                >
                  <AlertDialogContent>
                    <AlertDialogTitle>
                      {props.pendingPublish
                        ? t("panel.publishConfirmTitle")
                        : t("panel.unpublishConfirmTitle")}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      {props.pendingPublish
                        ? t("panel.publishConfirmDesc", { name: selected.name })
                        : t("panel.unpublishConfirmDesc", {
                            name: selected.name,
                          })}
                    </AlertDialogDescription>
                    {props.publishError && (
                      <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                        <span aria-hidden>⚠</span>
                        <span>
                          {props.publishErrorCode === AI_ERROR.MODEL_MISSING
                            ? t("panel.publishModelMissing")
                            : t("panel.publishFailed")}
                        </span>
                      </div>
                    )}
                    <AlertDialogFooter>
                      {/* 取消经 onOpenChange(false) 单路径收口,不双发 */}
                      <AlertDialogCancel>{t("panel.cancel")}</AlertDialogCancel>
                      {/* 确认钮为普通 button:AlertDialogAction 点击自动关
                          弹窗,失败条会随关弹窗丢失(与预定义添加弹窗同坑),
                          失败后弹窗保持打开由用户显式取消 */}
                      <button
                        type="button"
                        disabled={props.publishing}
                        onClick={props.onConfirmPublish}
                        className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:bg-primary/95 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {props.pendingPublish
                          ? t("panel.publish")
                          : t("panel.unpublish")}
                      </button>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            )}
            {!selected.editable && <div className="pb-4" />}
          </>
        )}
      </section>
      <AgentCreateDialog
        open={props.createOpen}
        modelConfigs={props.modelConfigs}
        creating={props.creating}
        createError={props.createError}
        onSubmit={props.onCreateSubmit}
        onCancel={props.onCancelCreate}
      />
      <DispatchDialog
        open={props.dispatchCreateOpen}
        creating={props.dispatchCreating}
        createError={props.dispatchError}
        onSubmit={props.onSubmitDispatchCreate}
        onCancel={props.onCancelDispatchCreate}
      />
      <AlertDialog
        open={props.pendingDispatchToggle !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) props.onCancelDispatchToggle();
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>
            {props.pendingDispatchToggle?.enabled
              ? t("dispatch.toggleConfirmTitleOn")
              : t("dispatch.toggleConfirmTitleOff")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {props.pendingDispatchToggle?.enabled
              ? t("dispatch.toggleConfirmDescOn")
              : t("dispatch.toggleConfirmDescOff")}
          </AlertDialogDescription>
          {props.dispatchToggleError && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <span aria-hidden>⚠</span>
              <span>{t("dispatch.toggleFailed")}</span>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>{t("panel.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={props.dispatchToggling}
              onClick={props.onConfirmDispatchToggle}
            >
              {props.pendingDispatchToggle?.enabled
                ? t("dispatch.toggleSubmitOn")
                : t("dispatch.toggleSubmitOff")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={props.pendingDispatchDeleteId !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) props.onCancelDispatchDelete();
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>
            {t("dispatch.deleteConfirmTitle")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("dispatch.deleteConfirmDesc")}
          </AlertDialogDescription>
          {props.dispatchDeleteError && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <span aria-hidden>⚠</span>
              <span>{t("dispatch.deleteFailed")}</span>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>{t("panel.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={props.dispatchDeleting}
              onClick={props.onConfirmDispatchDelete}
            >
              {t("panel.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={props.pendingDeleteId !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) props.onCancelDelete();
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>{t("panel.deleteConfirmTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("panel.deleteConfirmDesc", {
              name:
                props.agents.find((agent) => agent.id === props.pendingDeleteId)
                  ?.name ?? "",
            })}
          </AlertDialogDescription>
          {props.deleteError && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <span aria-hidden>⚠</span>
              <span>{t("panel.deleteFailed")}</span>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>{t("panel.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={props.deleting}
              onClick={props.onConfirmDelete}
            >
              {t("panel.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
