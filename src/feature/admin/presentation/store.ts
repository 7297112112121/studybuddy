/**
 * admin agent 配置客户端持有层:agent 清单与编辑草稿(整表单受控)、
 * agent 工具集绑定段与发布段;编排 action 调统一接口客户端端点词汇,
 * 竞态守卫与装载落定内化。发布/工具绑定生命周期绑定 agent 选中与保存链
 * (saveDraft 链式提交),与 agent 清单同一持有层。创建与删除已随 AXY-29
 * 收敛移除——实例存在性归 python 服务启动装配,本层无创建/删除分支。
 */
import { create } from "zustand";

import {
  fetchAdminAgents,
  fetchAdminUpdateAgent,
} from "@/feature/admin/requests";
import {
  fetchAdminAgentTools,
  fetchAdminUpdateAgentTools,
} from "@/feature/tool/requests";
import { fetchAdminSetAgentPublish } from "@/feature/agent-publish/requests";
import { type AiErrorCode } from "@/share/ai/error";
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
  /** 风险弹窗承载的待变更发布态(true=发布/false=取消;null 即弹窗关)。 */
  pendingPublish: boolean | null;
  /** 装载 agent 清单;返回末次契约结果(过期响应返回 null)。 */
  loadAgents: () => Promise<ApiResult<AdminAgentView[], ApiErrorCode> | null>;
  /** 选中 agent 并以其全量值还原编辑草稿。 */
  selectAgent: (agentId: string) => void;
  /** 编辑草稿整对象写回。 */
  setDraft: (draft: AdminAgentView) => void;
  /** 保存草稿:全量更新(嵌套 chatConfig 一并提交,框架 PATCH 语义按
      提交字段合并);成功后随单整组提交工具集(persistAgentTools),链式
      提交失败仅置 saveError 不改返回契约。 */
  saveDraft: () => Promise<ApiResult<AdminAgentView, ApiErrorCode> | null>;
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
  pendingPublish: null,

  loadAgents: async () => {
    const seq = ++agentsLoadSeq;
    const result = await fetchAdminAgents();
    if (seq !== agentsLoadSeq) return null;
    if (!result.ok) {
      set({ loaded: true, loadError: true });
      return result;
    }
    set((state) => ({
      // 装载以服务端清单为真源;选中项在合并清单中则同步还原草稿
      agents: result.data,
      loaded: true,
      loadError: false,
      ...(state.selectedId !== null &&
      result.data.some((item) => item.id === state.selectedId)
        ? { draft: result.data.find((item) => item.id === state.selectedId) }
        : {}),
    }));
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
    const result = await fetchAdminUpdateAgent(selected.id, {
      name: draft.name,
      systemPrompt: draft.systemPrompt,
      chatConfig: draft.chatConfig,
      modelConfigId: draft.modelConfigId ?? "",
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
    set({ pendingPublish: published, publishError: false });
  },

  confirmPublish: async () => {
    const { agents, selectedId, pendingPublish } = get();
    const selected = agents.find((agent) => agent.id === selectedId);
    if (!selected || pendingPublish === null) return null;
    set({ publishing: true, publishError: false });
    // 幂等无效果:重复确认服务端无二次效果;不级联清理既有会话
    const result = await fetchAdminSetAgentPublish(selected.id, {
      published: pendingPublish,
    });
    if (!result.ok) {
      // 失败留弹窗重试
      set({ publishing: false, publishError: true });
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

  cancelPublish: () => set({ pendingPublish: null, publishError: false }),
}));
