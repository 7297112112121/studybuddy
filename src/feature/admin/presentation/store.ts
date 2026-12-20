/**
 * admin agent 配置客户端持有层:agent 清单与编辑草稿(整表单受控)、
 * agent 工具集绑定段与发布段;编排 action 调统一接口客户端端点词汇,
 * 竞态守卫与装载落定内化。发布/工具绑定生命周期绑定 agent 选中与保存链
 * (saveDraft 链式提交),与 agent 清单同一持有层。(AXY-31:创建/删除
 * 分支恢复——创建经新建弹窗一步填全,删除经确认弹窗随链级联。)
 */
import { create } from "zustand";

import {
  fetchAdminAgents,
  fetchAdminCreateAgent,
  fetchAdminDeleteAgent,
  fetchAdminUpdateAgent,
} from "@/feature/admin/requests";
import {
  fetchAdminAgentTools,
  fetchAdminUpdateAgentTools,
} from "@/feature/tool/requests";
import { fetchAdminSetAgentPublish } from "@/feature/agent-publish/requests";
import { fetchAdminAgentModelBinding } from "@/feature/preset-agent/requests";
import type { PresetErrorCode } from "@/feature/preset-agent/error";
import { type AiErrorCode } from "@/share/ai/error";
import {
  fetchCreateDispatchRule,
  fetchDeleteDispatchRule,
  fetchDispatchRules,
  fetchSetDispatchRuleEnabled,
  fetchUpdateDispatchRule,
} from "@/feature/dispatch/requests";
import type { DispatchRuleView } from "@/feature/dispatch/validation";
import type {
  DispatchRuleCreateInput,
  DispatchRuleUpdateInput,
} from "@/feature/dispatch/validation";
import type {
  AdminAgentToolsView,
  AdminAgentView,
} from "@/feature/admin/validation";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import { invalidAgentDraftKeys } from "@/feature/admin/domain/agent-config";

/** 清单读域竞态守卫:单调序号,过期响应整体丢弃。 */
let agentsLoadSeq = 0;

type AdminAgentsState = {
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
  /** 当前选中 agent 的工具集草稿(复选选中态,整组替换提交)。 */
  agentToolIds: string[];
  /** 发布/取消发布请求在途:弹窗确认钮禁用防双发。 */
  publishing: boolean;
  /** 发布操作失败标记:风险弹窗内呈现失败条。 */
  publishError: boolean;
  /** 发布操作失败错误码:弹窗内按码区分呈现具体原因(MODEL_MISSING
   *  指引先绑模型),成功/重开弹窗即清除。 */
  publishErrorCode: string | null;
  /** 风险弹窗承载的待变更发布态(true=发布/false=取消;null 即弹窗关)。 */
  pendingPublish: boolean | null;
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
  /** 发起发布/取消发布(仅开弹窗,不提交)。 */
  requestPublish: (published: boolean) => void;
  /** 确认风险弹窗:提交发布状态变更(确认后唯一触发通道;写端点成功
      无载荷)。 */
  confirmPublish: () => Promise<ApiResult<undefined, ApiErrorCode> | null>;
  /** 取消风险弹窗:状态不变。 */
  cancelPublish: () => void;
};

export const useAdminAgentsStore = create<AdminAgentsState>()((set, get) => ({
  agents: [],
  selectedId: null,
  draft: null,
  saveError: false,
  fieldErrors: [],
  loadError: false,
  loaded: false,
  agentToolIds: [],
  publishing: false,
  publishError: false,
  publishErrorCode: null,
  pendingPublish: null,
  createOpen: false,
  creating: false,
  createError: false,
  pendingDeleteId: null,
  deleting: false,
  deleteError: false,
  dispatchRules: [],
  dispatchLoaded: false,
  dispatchLoadError: false,
  dispatchCreateOpen: false,
  dispatchCreating: false,
  dispatchError: false,
  pendingDispatchToggle: null,
  dispatchToggling: false,
  dispatchToggleError: false,
  pendingDispatchDeleteId: null,
  dispatchDeleting: false,
  dispatchDeleteError: false,

  loadAgents: async () => {
    const seq = ++agentsLoadSeq;
    const result = await fetchAdminAgents();
    if (seq !== agentsLoadSeq) return null;
    if (!result.ok) {
      set({ loaded: true, loadError: true });
      return result;
    }
    set({
      // 装载以服务端清单为真源;草稿不随装载还原——跨页面往返保留编辑
      // 中内容,还原/同步只走 selectAgent 与保存/放弃显式动作
      agents: result.data,
      loaded: true,
      loadError: false,
    });
    return result;
  },

  selectAgent: (agentId) => {
    const agent = get().agents.find((item) => item.id === agentId);
    if (!agent) return;
    set({
      selectedId: agentId,
      draft: agent,
      saveError: false,
      fieldErrors: [],
    });
  },

  setDraft: (draft) => set({ draft, fieldErrors: [] }),

  saveDraft: async () => {
    const { agents, selectedId, draft } = get();
    const selected = agents.find((agent) => agent.id === selectedId);
    if (!selected || draft === null) return null;
    // 客户端提交门:界限/交叉约束不过逐字段拦截,不发请求
    const invalidKeys = invalidAgentDraftKeys(draft);
    if (invalidKeys.length > 0) {
      set({ fieldErrors: invalidKeys });
      return null;
    }
    if (selected.isPreset === true) {
      // AXY-50 白名单换绑分支:预定义实例唯一可变更项是模型绑定(BR-03),
      // 整表单 PATCH 与工具集整组替换均不适用;成功就地合并绑定值,
      // 失败码透传(含预定义域码)
      const bindingResult = await fetchAdminAgentModelBinding(selected.id, {
        modelConfigId: draft.modelConfigId ?? "",
      });
      if (!bindingResult.ok) {
        set({ saveError: true });
        return bindingResult;
      }
      const merged: AdminAgentView = {
        ...selected,
        modelConfigId: draft.modelConfigId ?? "",
      };
      set((state) => ({
        agents: state.agents.map((agent) =>
          agent.id === selectedId ? merged : agent,
        ),
        draft: merged,
        saveError: false,
      }));
      return { ok: true, data: merged };
    }
    const result = await fetchAdminUpdateAgent(selected.id, {
      name: draft.name,
      systemPrompt: draft.systemPrompt,
      chatConfig: draft.chatConfig,
      modelConfigId: draft.modelConfigId ?? "",
      memoryEnabled: draft.memoryEnabled ?? false,
    });
    if (!result.ok) {
      set({ saveError: true });
      return result;
    }
    const toolsResult = await get().persistAgentTools(selected.id);
    set((state) => ({
      agents: state.agents.map((agent) =>
        agent.id === selectedId ? result.data : agent,
      ),
      draft: result.data,
      saveError: toolsResult === null || !toolsResult.ok,
    }));
    return result;
  },

  discardDraft: () => {
    const { agents, selectedId } = get();
    const agent = agents.find((item) => item.id === selectedId);
    if (!agent) return;
    set({
      draft: agent,
      saveError: false,
      fieldErrors: [],
    });
  },

  loadAgentTools: async (agentId) => {
    const result = await fetchAdminAgentTools(agentId);
    if (!result.ok) return result;
    set({ agentToolIds: result.data.toolIds });
    return result;
  },

  toggleAgentTool: (toolId, checked) =>
    set((state) => ({
      agentToolIds: checked
        ? [...state.agentToolIds, toolId]
        : state.agentToolIds.filter((id) => id !== toolId),
    })),

  persistAgentTools: async (agentId) => {
    // 整组替换:成败都不改本地绑定态,真源归服务端
    return await fetchAdminUpdateAgentTools(agentId, {
      toolIds: get().agentToolIds,
    });
  },

  requestPublish: (published) => {
    const { agents, selectedId } = get();
    const selected = agents.find((agent) => agent.id === selectedId);
    if (!selected) {
      throw new Error("未选中项不可发布");
    }
    // 仅开弹窗不提交,目标态交弹窗承载
    set({
      pendingPublish: published,
      publishError: false,
      publishErrorCode: null,
    });
  },

  confirmPublish: async () => {
    const { agents, selectedId, pendingPublish } = get();
    const selected = agents.find((agent) => agent.id === selectedId);
    if (!selected || pendingPublish === null) return null;
    set({ publishing: true, publishError: false, publishErrorCode: null });
    // 幂等无效果:重复确认服务端无二次效果;不级联清理既有会话
    const result = await fetchAdminSetAgentPublish(selected.id, {
      published: pendingPublish,
    });
    if (!result.ok) {
      // 失败留弹窗重试:错误码随行,弹窗内按码呈现具体原因
      set({
        publishing: false,
        publishError: true,
        publishErrorCode: result.error,
      });
      return result;
    }
    // 写端点成功无载荷:以确认的目标态写回清单行与草稿(真源在服务端,
    // 重开页面经清单读端点对齐)
    const published = pendingPublish;
    set((state) => ({
      agents: state.agents.map((agent) =>
        agent.id === selectedId ? { ...agent, published } : agent,
      ),
      draft:
        state.draft && state.draft.id === selectedId
          ? { ...state.draft, published }
          : state.draft,
      publishing: false,
      pendingPublish: null,
    }));
    return result;
  },

  cancelPublish: () =>
    set({ pendingPublish: null, publishError: false, publishErrorCode: null }),

  requestCreate: () => set({ createOpen: true, createError: false }),

  submitCreate: async (input) => {
    set({ creating: true, createError: false });
    const result = await fetchAdminCreateAgent(input);
    if (!result.ok) {
      // 失败留弹窗重试,载荷保留在弹窗内;失败条须随弹窗在场呈现
      set({ creating: false, createError: true, createOpen: true });
      return result;
    }
    // 成功:刷新清单为服务端真源并选中新项(草稿随选中还原)
    await get().loadAgents();
    get().selectAgent(result.data.id);
    set({ creating: false, createOpen: false });
    return result;
  },

  cancelCreate: () => set({ createOpen: false, createError: false }),

  requestDelete: (agentId) =>
    set({ pendingDeleteId: agentId, deleteError: false }),

  confirmDelete: async () => {
    const { pendingDeleteId, selectedId } = get();
    if (pendingDeleteId === null) return null;
    set({ deleting: true, deleteError: false });
    const result = await fetchAdminDeleteAgent(pendingDeleteId);
    if (!result.ok) {
      // 失败留弹窗重试
      set({ deleting: false, deleteError: true });
      return result;
    }
    // 成功:刷新清单为服务端真源;删除的是选中项则清选中与草稿
    await get().loadAgents();
    set((state) => ({
      ...(state.selectedId === pendingDeleteId
        ? { selectedId: null, draft: null, agentToolIds: [] }
        : {}),
      deleting: false,
      pendingDeleteId: null,
    }));
    void selectedId;
    return result;
  },

  cancelDelete: () => set({ pendingDeleteId: null, deleteError: false }),

  loadDispatchRules: async (agentId) => {
    const result = await fetchDispatchRules(agentId);
    if (!result.ok) {
      set({ dispatchLoaded: true, dispatchLoadError: true });
      return result;
    }
    set({
      dispatchRules: result.data,
      dispatchLoaded: true,
      dispatchLoadError: false,
    });
    return result;
  },

  requestDispatchCreate: () =>
    set({ dispatchCreateOpen: true, dispatchError: false }),

  submitDispatchCreate: async (input) => {
    const { selectedId } = get();
    if (selectedId === null) return null;
    set({ dispatchCreating: true, dispatchError: false });
    // agentId 以选中项为准,不信任弹窗载荷携带值
    const result = await fetchCreateDispatchRule({
      ...input,
      agentId: selectedId,
    });
    if (!result.ok) {
      // 失败留弹窗重试,载荷保留在弹窗内
      set({
        dispatchCreating: false,
        dispatchError: true,
        dispatchCreateOpen: true,
      });
      return result;
    }
    // 成功:刷新清单为服务端真源并收弹窗
    await get().loadDispatchRules(selectedId);
    set({ dispatchCreating: false, dispatchCreateOpen: false });
    return result;
  },

  cancelDispatchCreate: () =>
    set({ dispatchCreateOpen: false, dispatchError: false }),

  requestDispatchToggle: (ruleId, enabled) =>
    set({
      pendingDispatchToggle: { ruleId, enabled },
      dispatchToggleError: false,
    }),

  confirmDispatchToggle: async () => {
    const { pendingDispatchToggle, selectedId } = get();
    if (pendingDispatchToggle === null) return null;
    set({ dispatchToggling: true, dispatchToggleError: false });
    const result = await fetchSetDispatchRuleEnabled(
      pendingDispatchToggle.ruleId,
      pendingDispatchToggle.enabled,
    );
    if (!result.ok) {
      // 失败留弹窗重试
      set({ dispatchToggling: false, dispatchToggleError: true });
      return result;
    }
    // 成功:刷新清单为服务端真源并收弹窗
    if (selectedId !== null) {
      await get().loadDispatchRules(selectedId);
    }
    set({ dispatchToggling: false, pendingDispatchToggle: null });
    return result;
  },

  cancelDispatchToggle: () =>
    set({ pendingDispatchToggle: null, dispatchToggleError: false }),

  requestDispatchDelete: (ruleId) =>
    set({ pendingDispatchDeleteId: ruleId, dispatchDeleteError: false }),

  confirmDispatchDelete: async () => {
    const { pendingDispatchDeleteId, selectedId } = get();
    if (pendingDispatchDeleteId === null) return null;
    set({ dispatchDeleting: true, dispatchDeleteError: false });
    const result = await fetchDeleteDispatchRule(pendingDispatchDeleteId);
    if (!result.ok) {
      // 失败留弹窗重试
      set({ dispatchDeleting: false, dispatchDeleteError: true });
      return result;
    }
    // 成功:刷新清单为服务端真源并收弹窗
    if (selectedId !== null) {
      await get().loadDispatchRules(selectedId);
    }
    set({ dispatchDeleting: false, pendingDispatchDeleteId: null });
    return result;
  },

  cancelDispatchDelete: () =>
    set({ pendingDispatchDeleteId: null, dispatchDeleteError: false }),
}));
