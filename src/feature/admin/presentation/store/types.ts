/**
 * admin agent 配置 store 切片接口:按职责拆分的状态/编排类型与合并类型;各 slice
 * 经 StateCreator<AdminAgentsState, [], [], XxxSlice> 组合进 index.ts。
 */
import type { ApiErrorCode, ApiResult } from "@/config/error";
import type {
  AdminAgentToolsView,
  AdminAgentView,
} from "@/feature/admin/validation";
import type { PresetErrorCode } from "@/feature/preset-agent/error";
import type {
  DispatchRuleCreateInput,
  DispatchRuleView,
} from "@/feature/dispatch/validation";
import type { AiErrorCode } from "@/share/ai/error";

/** 清单/选中/草稿切片:agent 清单装载、选中还原与草稿编辑保存编排。 */
export interface AgentSlice {
  agents: AdminAgentView[];
  selectedId: string | null;
  /** 编辑草稿:选中项还原,整表单受控(嵌套 chatConfig)。 */
  draft: AdminAgentView | null;
  saveError: boolean;
  /** 校验失败字段键集合:保存拦截就地呈现,输入变化即清除。 */
  fieldErrors: string[];
  /** 清单装载失败标记:面板据此呈现错误条与重试入口。 */
  loadError: boolean;
  /** 首轮装载落定标记;失败分支由调用侧经失败分支策略分派。 */
  loaded: boolean;
  /** 装载 agent 清单;返回末次契约结果(过期响应返回 null)。 */
  loadAgents: () => Promise<ApiResult<AdminAgentView[], ApiErrorCode> | null>;
  /** 选中 agent 并以其全量值还原编辑草稿。 */
  selectAgent: (agentId: string) => void;
  /** 编辑草稿整对象写回。 */
  setDraft: (draft: AdminAgentView) => void;
  /** 保存草稿:普通实例全量更新(嵌套 chatConfig 一并提交,框架 PATCH
      语义按提交字段合并),成功后随单整组提交工具集(persistAgentTools),
      链式提交失败仅置 saveError 不改返回契约;预定义实例走白名单换绑
      分支(AXY-50 BR-03,仅模型绑定,失败码含预定义域码)。 */
  saveDraft: () => Promise<ApiResult<
    AdminAgentView,
    ApiErrorCode | PresetErrorCode
  > | null>;
  /** 放弃草稿(还原选中项全量原值)。 */
  discardDraft: () => void;
  /** 覆盖确认弹窗开合态(true=弹窗开)。 */
  pendingPresetUpdate: boolean;
  /** 覆盖请求在途:确认钮禁用防双发。 */
  presetUpdating: boolean;
  /** 覆盖失败类型:modelMissing=保存门模型绑定拦截,failed=其他失败;null=无。 */
  presetUpdateError: "modelMissing" | "failed" | null;
  /** 发起更新为系统预定义配置(仅开确认弹窗,不提交)。 */
  requestPresetUpdate: () => void;
  /** 确认覆盖:取当前定义显式提供字段整表单更新并写回清单/草稿;
      失败留弹窗;定义缺失时关闭弹窗并刷新清单不报错。 */
  confirmPresetUpdate: () => Promise<ApiResult<
    AdminAgentView,
    ApiErrorCode | PresetErrorCode
  > | null>;
  /** 取消覆盖:关闭弹窗并清失败态,配置不变。 */
  cancelPresetUpdate: () => void;
}

/** agent 工具集绑定切片:复选草稿与整组替换提交。 */
export interface AgentToolsSlice {
  /** 当前选中 agent 的工具集草稿(复选选中态,整组替换提交)。 */
  agentToolIds: string[];
  /** 装载指定 agent 当前工具集(复选初始态)。 */
  loadAgentTools: (
    agentId: string,
  ) => Promise<ApiResult<AdminAgentToolsView, ApiErrorCode> | null>;
  /** agent 工具集复选勾选/取消(草稿写回)。 */
  toggleAgentTool: (toolId: string, checked: boolean) => void;
  /** agent 工具集整组替换提交(agent 保存链集成点)。 */
  persistAgentTools: (
    agentId: string,
  ) => Promise<ApiResult<undefined, ApiErrorCode | AiErrorCode> | null>;
}

/** agent 新建/删除生命周期切片:弹窗开合、在途与失败标记及提交编排。 */
export interface AgentLifecycleSlice {
  /** 新建弹窗开合态(true=弹窗开)。 */
  createOpen: boolean;
  /** 创建请求在途:弹窗确认钮禁用防双发。 */
  creating: boolean;
  /** 创建失败标记:新建弹窗内呈现失败条。 */
  createError: boolean;
  /** 确认弹窗承载的待删除 agent id(null 即弹窗关)。 */
  pendingDeleteId: string | null;
  /** 删除请求在途:确认钮禁用防双发。 */
  deleting: boolean;
  /** 删除失败标记:确认弹窗内呈现失败条。 */
  deleteError: boolean;
  /** 打开新建弹窗。 */
  requestCreate: () => void;
  /** 提交新建(弹窗载荷直转;成功刷新清单并选中新项,失败留弹窗重试)。 */
  submitCreate: (input: {
    name: string;
    systemPrompt?: string;
    modelConfigId?: string;
  }) => Promise<ApiResult<{ id: string }, ApiErrorCode> | null>;
  /** 取消新建:弹窗关,状态不变。 */
  cancelCreate: () => void;
  /** 发起删除(仅开弹窗,不提交)。 */
  requestDelete: (agentId: string) => void;
  /** 确认删除(提交删除链;成功刷新清单并清选中,失败留弹窗重试)。 */
  confirmDelete: () => Promise<ApiResult<undefined, ApiErrorCode> | null>;
  /** 取消删除:状态不变。 */
  cancelDelete: () => void;
}

/** 发布/取消发布切片:风险弹窗承接待变更目标态与确认提交编排。 */
export interface PublishSlice {
  /** 发布/取消发布请求在途:弹窗确认钮禁用防双发。 */
  publishing: boolean;
  /** 发布操作失败标记:风险弹窗内呈现失败条。 */
  publishError: boolean;
  /** 发布操作失败错误码:弹窗内按码区分呈现具体原因(MODEL_MISSING
   *  指引先绑模型),成功/重开弹窗即清除。 */
  publishErrorCode: string | null;
  /** 风险弹窗承载的待变更发布态(true=发布/false=取消;null 即弹窗关)。 */
  pendingPublish: boolean | null;
  /** 发起发布/取消发布(仅开弹窗,不提交)。 */
  requestPublish: (published: boolean) => void;
  /** 确认风险弹窗:提交发布状态变更(确认后唯一触发通道;写端点成功
      无载荷)。 */
  confirmPublish: () => Promise<ApiResult<undefined, ApiErrorCode> | null>;
  /** 取消风险弹窗:状态不变。 */
  cancelPublish: () => void;
}

/** 投送规则切片:当前选中 agent 的投送规则清单与增删启停弹窗编排。 */
export interface DispatchSlice {
  /** 投送规则清单(当前选中 agent)。 */
  dispatchRules: DispatchRuleView[];
  dispatchLoaded: boolean;
  dispatchLoadError: boolean;
  /** 新建投送弹窗开合态。 */
  dispatchCreateOpen: boolean;
  dispatchCreating: boolean;
  dispatchError: boolean;
  /** 风险弹窗承载的待变更启停(null 即弹窗关)。 */
  pendingDispatchToggle: { ruleId: string; enabled: boolean } | null;
  dispatchToggling: boolean;
  dispatchToggleError: boolean;
  /** 风险弹窗承载的待删除规则 id(null 即弹窗关)。 */
  pendingDispatchDeleteId: string | null;
  dispatchDeleting: boolean;
  dispatchDeleteError: boolean;
  /** 装载选中 agent 的投送规则清单。 */
  loadDispatchRules: (
    agentId: string,
  ) => Promise<ApiResult<DispatchRuleView[], ApiErrorCode> | null>;
  /** 打开新建投送弹窗。 */
  requestDispatchCreate: () => void;
  /** 提交新建投送(弹窗载荷直转;agentId 以选中项为准;成功刷新清单并收弹窗,失败留弹窗重试)。 */
  submitDispatchCreate: (
    input: DispatchRuleCreateInput,
  ) => Promise<ApiResult<{ id: string }, ApiErrorCode> | null>;
  /** 取消新建投送。 */
  cancelDispatchCreate: () => void;
  /** 发起启停(仅开风险弹窗)。 */
  requestDispatchToggle: (ruleId: string, enabled: boolean) => void;
  /** 确认启停(成功刷新清单收弹窗,失败留弹窗重试)。 */
  confirmDispatchToggle: () => Promise<ApiResult<
    undefined,
    ApiErrorCode
  > | null>;
  /** 取消启停。 */
  cancelDispatchToggle: () => void;
  /** 发起删除投送规则(仅开弹窗)。 */
  requestDispatchDelete: (ruleId: string) => void;
  /** 确认删除(成功刷新清单收弹窗,失败留弹窗重试)。 */
  confirmDispatchDelete: () => Promise<ApiResult<
    undefined,
    ApiErrorCode
  > | null>;
  /** 取消删除。 */
  cancelDispatchDelete: () => void;
}

/** 合并 store 类型:五切片交叉。 */
export type AdminAgentsState = AgentSlice &
  AgentToolsSlice &
  AgentLifecycleSlice &
  PublishSlice &
  DispatchSlice;
