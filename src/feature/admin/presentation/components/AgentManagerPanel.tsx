"use client";

/**
 * Agent 管理主从面板(组合层):左清单列 + 右编辑区;编辑区装配
 * AgentConfigForm(基础/调优平铺 + 高危折叠区),未保存改动以条提示与
 * 字段高亮自证,不再设对比视图。
 */
import { useState } from "react";
import { useTranslations } from "next-intl";

import type { AdminAgentGuidanceView } from "@/feature/agent-guidance/validation";
import type { AdminAgentView } from "@/feature/admin/validation";
import type { AdminToolView } from "@/feature/tool/validation";
import type { ModelConfigView } from "@/feature/model-config/validation";
import { diffFieldKeys } from "@/feature/admin/domain/agent-config";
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
  /** 编辑草稿:选中项还原或新建占位,整表单受控。 */
  draft: AdminAgentView | null;
  saveError: boolean;
  /** 删除进行中:确认层确认钮禁用防双发。 */
  deleting: boolean;
  /** 删除失败:呈现失败条。 */
  deleteError: boolean;
  /** 校验失败字段键集合:保存拦截就地呈现。 */
  fieldErrors: ReadonlySet<string>;
  /** 引导配置草稿(未装载为 null,区段不呈现)。 */
  guidance?: AdminAgentGuidanceView | null;
  /** 引导配置提交门拦截字段键集合。 */
  guidanceFieldErrors?: ReadonlySet<string>;
  /** 引导配置草稿偏离装载基线(并入未保存条判定)。 */
  guidanceChanged?: boolean;
  /** 引导配置装载失败标记(区段空态提示)。 */
  guidanceLoadError?: boolean;
  /** 引导配置草稿整对象写回。 */
  onGuidanceChange?: (view: AdminAgentGuidanceView) => void;
  loadError: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDraftChange: (draft: AdminAgentView) => void;
  /** 工具复选勾选/取消(草稿写回)。 */
  onToggleTool: (toolId: string, checked: boolean) => void;
  onSave: () => void;
  onDiscard: () => void;
  /** 删除当前选中项(确认层确认后触发,store 落定)。 */
  onDelete: () => void;
  onRetry: () => void;
  /** 发布/取消发布请求在途:弹窗确认钮禁用防双发。 */
  publishing: boolean;
  /** 发布操作失败标记:风险弹窗内呈现失败条(BR-05)。 */
  publishError: boolean;
  /** 风险弹窗承载的待变更发布态(true=发布/false=取消;null 即弹窗关)。 */
  pendingPublish: boolean | null;
  /** 发起发布/取消发布(风险弹窗开合入口,目标态直传)。 */
  onTogglePublish: (published: boolean) => void;
  /** 确认风险弹窗(确认钮直转,store 落定)。 */
  onConfirmPublish: () => void;
  /** 取消风险弹窗:状态不变(BR-05/AC-3)。 */
  onCancelPublish: () => void;
};

export default function AgentManagerPanel(props: AgentManagerPanelProps) {
  const t = useTranslations("admin");
  const selected =
    props.agents.find((agent) => agent.id === props.selectedId) ?? null;
  const draft = props.draft;
  const modified =
    selected != null &&
    draft != null &&
    (diffFieldKeys(selected, draft).length > 0 ||
      props.guidanceChanged === true);
  // 删除确认层开合:模态挡住清单无换选路径,确认/取消即收;选中项移除时
  // 确认层随编辑区一并消失,无残留。
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden rounded-xl border border-border bg-card">
      <aside className="flex w-[280px] shrink-0 flex-col border-r border-border">
        <div className="p-4">
          <button
            type="button"
            onClick={props.onCreate}
            className="h-10 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
          >
            {t("panel.create")}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto pb-2">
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
            props.agents.map((agent) => {
              const active = agent.id === props.selectedId;
              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => props.onSelect(agent.id)}
                  className={`flex w-full flex-col gap-1 border-l-2 px-4 py-2.5 text-left transition-colors ${
                    active
                      ? "border-primary bg-accent"
                      : "border-transparent hover:bg-muted active:bg-accent"
                  }`}
                >
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <span className="truncate">{agent.name}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        agent.editable
                          ? "bg-primary/15 text-primary"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {agent.editable
                        ? t("panel.editable")
                        : t("panel.readonly")}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        agent.published === false
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {agent.published === false
                        ? t("panel.unpublished")
                        : t("panel.published")}
                    </span>
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {t("panel.createdAt", { time: agent.createdAt })}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </aside>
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
                guidance={props.guidance}
                guidanceFieldErrors={props.guidanceFieldErrors}
                onGuidanceChange={props.onGuidanceChange}
                disabled={!selected.editable}
                onDraftChange={props.onDraftChange}
                onToggleTool={props.onToggleTool}
              />
            </div>
            {selected.editable && (
              <div className="flex flex-col gap-2 border-t border-border px-4 py-4">
                {props.saveError && (
                  <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    <span aria-hidden>⚠</span>
                    <span>{t("panel.saveFailed")}</span>
                  </div>
                )}
                {props.deleteError && (
                  <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    <span aria-hidden>⚠</span>
                    <span>{t("panel.deleteFailed")}</span>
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
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    className="h-9 rounded-lg border border-destructive/50 px-4 text-sm text-destructive transition-colors hover:bg-destructive/10 active:bg-destructive/15"
                  >
                    {t("panel.delete")}
                  </button>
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
                        <span>{t("panel.publishFailed")}</span>
                      </div>
                    )}
                    <AlertDialogFooter>
                      {/* 取消经 onOpenChange(false) 单路径收口,不双发 */}
                      <AlertDialogCancel>{t("panel.cancel")}</AlertDialogCancel>
                      <AlertDialogAction
                        disabled={props.publishing}
                        onClick={props.onConfirmPublish}
                      >
                        {props.pendingPublish
                          ? t("panel.publish")
                          : t("panel.unpublish")}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <AlertDialog
                  open={confirmingDelete}
                  onOpenChange={(nextOpen) =>
                    !nextOpen && setConfirmingDelete(false)
                  }
                >
                  <AlertDialogContent>
                    <AlertDialogTitle>
                      {t("panel.deleteConfirmTitle")}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      {t("panel.deleteConfirmDesc", { name: selected.name })}
                    </AlertDialogDescription>
                    <AlertDialogFooter>
                      <AlertDialogCancel
                        onClick={() => setConfirmingDelete(false)}
                      >
                        {t("panel.cancel")}
                      </AlertDialogCancel>
                      <AlertDialogAction
                        disabled={props.deleting}
                        onClick={() => {
                          setConfirmingDelete(false);
                          props.onDelete();
                        }}
                      >
                        {t("panel.delete")}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            )}
            {!selected.editable && <div className="pb-4" />}
          </>
        )}
      </section>
    </div>
  );
}
