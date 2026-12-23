"use client";

import type { AdminAgentView } from "@/feature/admin/validation";
import type { AdminToolView } from "@/feature/tool/validation";
import type { ModelConfigView } from "@/feature/model-config/validation";
import type {
  DispatchActionType,
  DispatchRuleView,
  DispatchScheduleSpec,
} from "@/feature/dispatch/validation";

export type AdminAgentItem = AdminAgentView;

export type AgentManagerPanelProps = {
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
  /** 覆盖确认弹窗开合态(true=弹窗开)。 */
  pendingPresetUpdate: boolean;
  /** 覆盖请求在途:确认钮禁用防双发。 */
  presetUpdating: boolean;
  /** 覆盖失败类型:modelMissing / failed / null。 */
  presetUpdateError: "modelMissing" | "failed" | null;
  /** 发起更新为系统预定义配置(仅开确认弹窗,不提交)。 */
  onRequestPresetUpdate: () => void;
  /** 确认覆盖(弹窗确认钮直转,store 落定)。 */
  onConfirmPresetUpdate: () => void;
  /** 取消覆盖(弹窗取消:状态不变)。 */
  onCancelPresetUpdate: () => void;
  /** 投送区段(AXY-32):规则清单与开合态。 */
  dispatchRules: DispatchRuleView[];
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
    scheduleSpec: DispatchScheduleSpec;
    actionType: DispatchActionType;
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
