/**
 * 工具客户端持有层:平台工具清单与工具表单草稿(连接配置可变区文本
 * 承载)、启停与禁用确认弹窗编排;编排 action 调统一接口客户端端点词汇
 * (tool),竞态守卫与装载落定内化。agent 面板的工具集绑定态归 agent
 * 配置持有层(admin),本持有层只承载工具页段。
 */
import { create } from "zustand";

import {
  fetchAdminCreateTool,
  fetchAdminSetToolState,
  fetchAdminToolAffectedAgents,
  fetchAdminToolGroupAffectedAgents,
  fetchAdminSetToolGroupState,
  fetchAdminTools,
  fetchAdminUpdateTool,
} from "@/feature/tool/requests";
import { type AiErrorCode } from "@/share/ai/error";
import type {
  AdminToolGroupView,
  AdminToolView,
} from "@/feature/tool/validation";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  EMPTY_TOOL_DRAFT,
  invalidToolCredentialKeys,
  invalidToolDraftKeys,
  toolDraftFromView,
  toolDraftToConnectionConfig,
  type ToolDraft,
} from "@/feature/tool/domain/tool-draft";

/** 组视图落清单:成员行整组写回 enabled(组视图为成员一致值的单一来源)。 */
function applyGroupState(
  tools: AdminToolView[],
  view: AdminToolGroupView,
): AdminToolView[] {
  const members = new Set(view.memberToolIds);
  return tools.map((tool) =>
    members.has(tool.id) ? { ...tool, enabled: view.enabled } : tool,
  );
}

/** 清单读域竞态守卫:单调序号,过期响应整体丢弃。 */
let toolsLoadSeq = 0;

/** 本地未持久工具 id 前缀(新建保存前仅存在于客户端)。 */
const TOOL_LOCAL_ID_PREFIX = "tool-local-";
let toolLocalSeq = 0;

type ToolState = {
  /** 平台工具清单(工具页数据源)。 */
  tools: AdminToolView[];
  /** 工具清单装载失败标记。 */
  toolsLoadError: boolean;
  /** 工具页选中项 id(未持久占位含 tool-local- 前缀)。 */
  selectedToolId: string | null;
  /** 工具表单草稿(连接配置可变区文本承载)。 */
  toolDraft: ToolDraft | null;
  /** 工具保存校验失败字段键集合。 */
  toolFieldErrors: string[];
  /** 工具保存失败标记。 */
  toolSaveError: boolean;
  /** 工具启停请求在途:开关与弹窗确认钮禁用防双发。 */
  toolToggling: boolean;
  /** 禁用确认弹窗载荷(受影响 agent 名单):非 null 即弹窗开。 */
  kickAgents: { agentId: string; agentName: string }[] | null;
  /** 受影响名单反查在途标记。 */
  kickLoading: boolean;
  /** 禁用确认弹窗承载的待禁用工具 id(弹窗只承载单个工具,与选中态解耦)。 */
  pendingKickToolId: string | null;
  /** 组停用确认弹窗载荷(受影响 agent 名单):非 null 即弹窗开。 */
  groupKickAgents: { agentId: string; agentName: string }[] | null;
  /** 组受影响名单反查在途标记。 */
  groupKickLoading: boolean;
  /** 组停用确认弹窗承载的待停用组键。 */
  pendingKickGroupKey: string | null;
  /** 装载平台工具清单;返回末次契约结果(过期响应返回 null)。 */
  loadTools: () => Promise<ApiResult<
    AdminToolView[],
    ApiErrorCode | AiErrorCode
  > | null>;
  /** 选中工具并以全量值还原表单草稿。 */
  selectTool: (toolId: string) => void;
  /** 新建 mcp 工具占位(未持久,保存走创建,默认禁用)。 */
  createTool: (placeholderName: string) => void;
  /** 工具草稿整对象写回。 */
  setToolDraft: (draft: ToolDraft) => void;
  /** 保存工具草稿:未持久占位走创建,其余走更新;提交门不过不发请求,
      成功后重载清单。 */
  saveToolDraft: () => Promise<ApiResult<
    AdminToolView,
    ApiErrorCode | AiErrorCode
  > | null>;
  /** 放弃工具草稿(还原选中项全量原值)。 */
  discardToolDraft: () => void;
  /** 工具启停:启用直置;禁用先经受影响名单反查(有绑定开确认弹窗,
      无绑定直接禁用)。 */
  toggleToolState: (
    tool: AdminToolView,
    enabled: boolean,
  ) => Promise<ApiResult<AdminToolView, ApiErrorCode | AiErrorCode> | null>;
  /** 确认踢出:携带确认提交禁用并收口弹窗。 */
  confirmKick: () => Promise<ApiResult<
    AdminToolView,
    ApiErrorCode | AiErrorCode
  > | null>;
  /** 取消禁用确认弹窗。 */
  cancelKick: () => void;
  /** 工具组级整体启停:启用直置;停用先经组受影响名单反查(有绑定开
   *  确认弹窗,无绑定直接停用)。 */
  toggleGroupState: (
    groupKey: string,
    enabled: boolean,
  ) => Promise<ApiResult<
    AdminToolGroupView,
    ApiErrorCode | AiErrorCode
  > | null>;
  /** 组确认踢出:携带确认提交组停用并收口弹窗。 */
  confirmGroupKick: () => Promise<ApiResult<
    AdminToolGroupView,
    ApiErrorCode | AiErrorCode
  > | null>;
  /** 取消组停用确认弹窗。 */
  cancelGroupKick: () => void;
  /** 联网搜索密钥输入草稿(只写不读,不回显旧密钥)。 */
  toolCredentialApiKey: string;
  /** 联网搜索密钥提交门失败字段键集合。 */
  toolCredentialFieldErrors: string[];
  /** 联网搜索密钥保存在途标记(保存钮禁用防双发)。 */
  toolCredentialSaving: boolean;
  /** 联网搜索密钥保存失败标记。 */
  toolCredentialSaveError: boolean;
  /** 写回联网搜索密钥输入草稿并清空错误态。 */
  setToolCredentialApiKey: (value: string) => void;
  /** 保存联网搜索密钥(AXY-58 骨架,实现归 plan_and_implement)。 */
  saveToolCredential: () => Promise<ApiResult<
    AdminToolView,
    ApiErrorCode | AiErrorCode
  > | null>;
};

export const useToolStore = create<ToolState>()((set, get) => ({
  tools: [],
  toolsLoadError: false,
  selectedToolId: null,
  toolDraft: null,
  toolFieldErrors: [],
  toolSaveError: false,
  toolToggling: false,
  kickAgents: null,
  kickLoading: false,
  pendingKickToolId: null,
  groupKickAgents: null,
  groupKickLoading: false,
  pendingKickGroupKey: null,
  toolCredentialApiKey: "",
  toolCredentialFieldErrors: [],
  toolCredentialSaving: false,
  toolCredentialSaveError: false,

  loadTools: async () => {
    const seq = ++toolsLoadSeq;
    const result = await fetchAdminTools();
    if (seq !== toolsLoadSeq) return null;
    if (!result.ok) {
      set({ toolsLoadError: true });
      return result;
    }
    set({ tools: result.data, toolsLoadError: false });
    return result;
  },

  selectTool: (toolId) => {
    const tool = get().tools.find((item) => item.id === toolId);
    if (!tool) return;
    set({
      selectedToolId: toolId,
      toolDraft: toolDraftFromView(tool),
      toolSaveError: false,
      toolFieldErrors: [],
      toolCredentialApiKey: "",
      toolCredentialFieldErrors: [],
      toolCredentialSaveError: false,
    });
  },

  setToolCredentialApiKey: (value) =>
    set({
      toolCredentialApiKey: value,
      toolCredentialFieldErrors: [],
      toolCredentialSaveError: false,
    }),

  saveToolCredential: async () => {
    const { selectedToolId, tools, toolCredentialApiKey } = get();
    if (selectedToolId === null) return null;
    const selectedTool = tools.find((item) => item.id === selectedToolId);
    if (selectedTool === undefined) return null;
    const invalidKeys = invalidToolCredentialKeys(
      toolCredentialApiKey,
      selectedTool.hasCredential,
    );
    if (invalidKeys.length > 0) {
      set({ toolCredentialFieldErrors: invalidKeys });
      return null;
    }
    set({ toolCredentialSaving: true, toolCredentialSaveError: false });
    const result = await fetchAdminUpdateTool(selectedToolId, {
      apiKey: toolCredentialApiKey,
    });
    if (!result.ok) {
      set({ toolCredentialSaving: false, toolCredentialSaveError: true });
      return result;
    }
    set({
      toolCredentialSaving: false,
      toolCredentialSaveError: false,
      toolCredentialFieldErrors: [],
      toolCredentialApiKey: "",
    });
    void get().loadTools();
    return result;
  },

  createTool: (placeholderName) => {
    set({
      selectedToolId: `${TOOL_LOCAL_ID_PREFIX}${++toolLocalSeq}`,
      toolDraft: { ...EMPTY_TOOL_DRAFT, name: placeholderName },
      toolSaveError: false,
      toolFieldErrors: [],
    });
  },

  setToolDraft: (draft) => set({ toolDraft: draft, toolFieldErrors: [] }),

  saveToolDraft: async () => {
    const { selectedToolId, toolDraft } = get();
    if (selectedToolId === null || toolDraft === null) return null;
    // 客户端提交门:必填与 JSON 可变区逐项拦截,不发请求
    const invalidKeys = invalidToolDraftKeys(toolDraft);
    if (invalidKeys.length > 0) {
      set({ toolFieldErrors: invalidKeys });
      return null;
    }
    const input = {
      name: toolDraft.name,
      description: toolDraft.description,
      isTeamDeveloped: toolDraft.isTeamDeveloped,
      connectionConfig: toolDraftToConnectionConfig(toolDraft),
    };
    // 未持久占位项走创建(全量含连接配置),其余走更新(key 与分类不可改)
    if (selectedToolId.startsWith(TOOL_LOCAL_ID_PREFIX)) {
      const result = await fetchAdminCreateTool(input);
      if (!result.ok) {
        set({ toolSaveError: true });
        return result;
      }
      set({ toolSaveError: false });
      void get().loadTools();
      return result;
    }
    const result = await fetchAdminUpdateTool(selectedToolId, input);
    if (!result.ok) {
      set({ toolSaveError: true });
      return result;
    }
    set({ toolSaveError: false });
    void get().loadTools();
    return result;
  },

  discardToolDraft: () => {
    const { tools, selectedToolId } = get();
    const tool = tools.find((item) => item.id === selectedToolId);
    if (!tool) return;
    set({
      toolDraft: toolDraftFromView(tool),
      toolSaveError: false,
      toolFieldErrors: [],
    });
  },

  toggleToolState: async (tool, enabled) => {
    set({ toolToggling: true });
    if (enabled) {
      // 启用无踢出语义,直置不开确认弹窗
      const result = await fetchAdminSetToolState(tool.id, {
        enabled: true,
        confirmKick: false,
      });
      if (!result.ok) {
        set({ toolToggling: false });
        return result;
      }
      set((state) => ({
        tools: state.tools.map((item) =>
          item.id === tool.id ? result.data : item,
        ),
        toolToggling: false,
        kickAgents: null,
      }));
      return result;
    }
    // 禁用先反查受影响名单(adminToolAffectedAgentsSchema):有绑定开确认
    // 弹窗不提交,无绑定直接禁用
    const affected = await fetchAdminToolAffectedAgents(tool.id);
    if (!affected.ok) {
      set({ toolToggling: false });
      return affected;
    }
    if (affected.data.agents.length > 0) {
      set({
        kickAgents: affected.data.agents,
        kickLoading: false,
        toolToggling: false,
        pendingKickToolId: tool.id,
      });
      return null;
    }
    const result = await fetchAdminSetToolState(tool.id, {
      enabled: false,
      confirmKick: false,
    });
    if (!result.ok) {
      set({ toolToggling: false });
      return result;
    }
    set((state) => ({
      tools: state.tools.map((item) =>
        item.id === tool.id ? result.data : item,
      ),
      toolToggling: false,
    }));
    return result;
  },

  confirmKick: async () => {
    const { selectedToolId, pendingKickToolId, tools } = get();
    // 确认弹窗只承载单个待禁用工具:弹窗承载 id 优先,选中态缺失时
    // 以清单中启用态工具兜底(契约兜底链保留)
    const targetId =
      pendingKickToolId ??
      selectedToolId ??
      tools.find((item) => item.enabled)?.id;
    if (targetId === null || targetId === undefined) return null;
    const result = await fetchAdminSetToolState(targetId, {
      enabled: false,
      confirmKick: true,
    });
    if (!result.ok) {
      set({ toolToggling: false });
      return result;
    }
    set((state) => ({
      tools: state.tools.map((item) =>
        item.id === targetId ? result.data : item,
      ),
      kickAgents: null,
      pendingKickToolId: null,
      toolToggling: false,
    }));
    return result;
  },

  cancelKick: () => set({ kickAgents: null, pendingKickToolId: null }),

  toggleGroupState: async (groupKey, enabled) => {
    set({ toolToggling: true });
    if (enabled) {
      const result = await fetchAdminSetToolGroupState(groupKey, {
        enabled: true,
        confirmKick: false,
      });
      if (!result.ok) {
        set({ toolToggling: false });
        return result;
      }
      set((state) => ({
        tools: applyGroupState(state.tools, result.data),
        toolToggling: false,
      }));
      return result;
    }
    // 停用先反查组受影响名单:有绑定开确认弹窗不提交,无绑定直接停用
    set({ groupKickLoading: true });
    const affected = await fetchAdminToolGroupAffectedAgents(groupKey);
    if (!affected.ok) {
      set({ toolToggling: false, groupKickLoading: false });
      return affected;
    }
    if (affected.data.agents.length > 0) {
      set({
        groupKickAgents: affected.data.agents,
        pendingKickGroupKey: groupKey,
        groupKickLoading: false,
        toolToggling: false,
      });
      return null;
    }
    const result = await fetchAdminSetToolGroupState(groupKey, {
      enabled: false,
      confirmKick: false,
    });
    if (!result.ok) {
      set({ toolToggling: false });
      return result;
    }
    set((state) => ({
      tools: applyGroupState(state.tools, result.data),
      toolToggling: false,
    }));
    return result;
  },

  confirmGroupKick: async () => {
    const { pendingKickGroupKey } = get();
    if (pendingKickGroupKey === null) return null;
    const result = await fetchAdminSetToolGroupState(pendingKickGroupKey, {
      enabled: false,
      confirmKick: true,
    });
    if (!result.ok) {
      set({ toolToggling: false });
      return result;
    }
    set((state) => ({
      tools: applyGroupState(state.tools, result.data),
      groupKickAgents: null,
      pendingKickGroupKey: null,
      toolToggling: false,
    }));
    return result;
  },

  cancelGroupKick: () =>
    set({ groupKickAgents: null, pendingKickGroupKey: null }),
}));
