/**
 * admin 客户端持有层:agent 清单与编辑草稿(整表单受控);编排 action 调
 * 统一接口客户端端点词汇(admin),竞态守卫与装载落定内化。
 */
import { create } from "zustand";

import {
  fetchAdminAgents,
  fetchAdminCreateAgent,
  fetchAdminCreateModelConfig,
  fetchAdminDeleteAgent,
  fetchAdminDeleteModelConfig,
  fetchAdminModelConfigs,
  fetchAdminUpdateAgent,
  fetchAdminUpdateModelConfig,
} from "@/api/admin";
import { AI_ERROR, type AiErrorCode } from "@/ai/error";
import type {
  AdminAgentToolsView,
  AdminAgentView,
  AdminToolView,
  ModelConfigView,
} from "@/validation/admin";
import type { ApiErrorCode, ApiResult } from "@/common/error";
import {
  AGENT_CHAT_CONFIG_DEFAULTS,
  EMPTY_TOOL_DRAFT,
  invalidAgentDraftKeys,
  invalidModelConfigDraftKeys,
  toolDraftFromView,
  type ModelConfigDraft,
  type ToolDraft,
} from "@/features/admin/utils";

/** 清单读域竞态守卫:单调序号,过期响应整体丢弃。 */
let agentsLoadSeq = 0;

/** 模型配置清单读域竞态守卫:单调序号,过期响应整体丢弃。 */
let modelConfigsLoadSeq = 0;

/** 本地未持久 agent id 前缀(创建保存前仅存在于客户端)。 */
export const LOCAL_ID_PREFIX = "local-";
let localSeq = 0;

/** 本地未持久模型配置 id 前缀(判定与 agent 占位一致)。 */
const MODEL_LOCAL_ID_PREFIX = "model-local-";
let modelLocalSeq = 0;

/** 本地未持久工具 id 前缀(新建保存前仅存在于客户端)。 */
const TOOL_LOCAL_ID_PREFIX = "tool-local-";
let toolLocalSeq = 0;

type AdminState = {
  agents: AdminAgentView[];
  selectedId: string | null;
  /** 编辑草稿:选中项还原或新建占位,整表单受控(嵌套 chatConfig)。 */
  draft: AdminAgentView | null;
  saveError: boolean;
  /** 删除进行中标记:确认层确认钮据此禁用防双发。 */
  deleting: boolean;
  /** 删除失败标记:面板据此呈现失败条。 */
  deleteError: boolean;
  /** 校验失败字段键集合:保存拦截就地呈现,输入变化即清除。 */
  fieldErrors: string[];
  /** 清单装载失败标记:面板据此呈现错误条与重试入口。 */
  loadError: boolean;
  /** 首轮装载落定标记;失败分支由调用侧经失败分支策略分派。 */
  loaded: boolean;
  /** 平台模型配置清单(agent 表单模型下拉与模型配置页共用)。 */
  modelConfigs: ModelConfigView[];
  /** 模型配置清单装载失败标记。 */
  modelConfigsLoadError: boolean;
  /** 模型配置页选中项 id(未持久占位含 model-local- 前缀)。 */
  selectedModelConfigId: string | null;
  /** 模型配置编辑草稿(apiKey 只写不读)。 */
  modelConfigDraft: ModelConfigDraft | null;
  /** 模型配置保存失败标记。 */
  modelConfigSaveError: boolean;
  /** 模型配置删除进行中标记。 */
  modelConfigDeleting: boolean;
  /** 模型配置删除失败标记(含被绑定阻止,分臂见 modelConfigDeleteBlocked)。 */
  modelConfigDeleteError: boolean;
  /** 删除被 agent 绑定阻止标记(业务裁决:阻止删除)。 */
  modelConfigDeleteBlocked: boolean;
  /** 模型配置校验失败字段键集合。 */
  modelConfigFieldErrors: string[];
  /** 选中模型配置并以全量值还原编辑草稿(apiKey 恒空)。 */
  selectModelConfig: (configId: string) => void;
  /** 创建模型配置占位项(apiKey 新建必填)。 */
  createModelConfig: (placeholderName: string) => void;
  /** 模型配置草稿整对象写回。 */
  setModelConfigDraft: (draft: ModelConfigDraft) => void;
  /** 保存模型配置草稿:未持久项走创建(密钥必填),其余走更新(apiKey
      留空 = 保留旧值);成功后重载清单。 */
  saveModelConfigDraft: () => Promise<ApiResult<
    ModelConfigView,
    ApiErrorCode | AiErrorCode
  > | null>;
  /** 删除当前选中模型配置:未持久占位纯本地移除;被绑定阻止置
      modelConfigDeleteBlocked,其余失败置 modelConfigDeleteError。 */
  deleteModelConfig: () => Promise<ApiResult<
    undefined,
    ApiErrorCode | AiErrorCode
  > | null>;
  /** 放弃模型配置草稿(还原选中项全量原值)。 */
  discardModelConfigDraft: () => void;
  /** 装载 agent 清单;返回末次契约结果(过期响应返回 null)。 */
  loadAgents: () => Promise<ApiResult<AdminAgentView[], ApiErrorCode> | null>;
  /** 装载平台模型配置清单;返回末次契约结果(过期响应返回 null)。 */
  loadModelConfigs: () => Promise<ApiResult<
    ModelConfigView[],
    ApiErrorCode
  > | null>;
  /** 选中 agent 并以其全量值还原编辑草稿。 */
  selectAgent: (agentId: string) => void;
  /** 创建占位项置顶(未持久,保存时走创建分支),配置区按框架默认值预填。 */
  createAgent: (placeholderName: string) => void;
  /** 编辑草稿整对象写回。 */
  setDraft: (draft: AdminAgentView) => void;
  /** 保存草稿:未持久项走创建,其余走全量更新(嵌套 chatConfig 一并提交,
      框架 PATCH 语义按提交字段合并);返回末次契约结果。 */
  saveDraft: () => Promise<ApiResult<
    { id: string } | AdminAgentView,
    ApiErrorCode
  > | null>;
  /** 放弃草稿(还原选中项全量原值)。 */
  discardDraft: () => void;
  /** 删除当前选中项:未持久占位纯本地移除,持久项调删除端点(python 侧
   *  级联删其会话);成功或占位移除后清空选中与草稿,失败置 deleteError
   *  且清单保留,返回末次契约结果。 */
  deleteAgent: () => Promise<ApiResult<undefined, ApiErrorCode> | null>;
  // ── 工具域(工具管理页;agent 工具区段共用清单) ──
  /** 平台工具清单(工具页与 agent 工具区段共用数据源)。 */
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
  /** 当前选中 agent 的工具集草稿(复选选中态,整组替换提交)。 */
  agentToolIds: string[];
  /** 装载平台工具清单;返回末次契约结果(过期响应返回 null)。 */
  loadTools: () => Promise<
    ApiResult<AdminToolView[], ApiErrorCode | AiErrorCode> | null
  >;
  /** 选中工具并以全量值还原表单草稿。 */
  selectTool: (toolId: string) => void;
  /** 新建 mcp 工具占位(未持久,保存走创建,默认禁用)。 */
  createTool: (placeholderName: string) => void;
  /** 工具草稿整对象写回。 */
  setToolDraft: (draft: ToolDraft) => void;
  /** 保存工具草稿:未持久占位走创建,其余走更新;JSON 可变区折算与
      提交门归实现轨。 */
  saveToolDraft: () => Promise<
    ApiResult<AdminToolView, ApiErrorCode | AiErrorCode> | null
  >;
  /** 放弃工具草稿(还原选中项全量原值)。 */
  discardToolDraft: () => void;
  /** 工具启停:启用直置;禁用先经受影响名单反查(有绑定开确认弹窗,
      无绑定直接禁用)——编排归实现轨。 */
  toggleToolState: (
    tool: AdminToolView,
    enabled: boolean,
  ) => Promise<ApiResult<AdminToolView, ApiErrorCode | AiErrorCode> | null>;
  /** 确认踢出:携带 confirmKick 提交禁用(编排归实现轨)。 */
  confirmKick: () => Promise<
    ApiResult<AdminToolView, ApiErrorCode | AiErrorCode> | null
  >;
  /** 取消禁用确认弹窗。 */
  cancelKick: () => void;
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
};

export const useAdminStore = create<AdminState>()((set, get) => ({
  agents: [],
  selectedId: null,
  draft: null,
  saveError: false,
  deleting: false,
  deleteError: false,
  fieldErrors: [],
  loadError: false,
  loaded: false,
  modelConfigs: [],
  modelConfigsLoadError: false,
  selectedModelConfigId: null,
  modelConfigDraft: null,
  modelConfigSaveError: false,
  modelConfigDeleting: false,
  modelConfigDeleteError: false,
  modelConfigDeleteBlocked: false,
  modelConfigFieldErrors: [],
  tools: [],
  toolsLoadError: false,
  selectedToolId: null,
  toolDraft: null,
  toolFieldErrors: [],
  toolSaveError: false,
  toolToggling: false,
  kickAgents: null,
  kickLoading: false,
  agentToolIds: [],

  loadAgents: async () => {
    const seq = ++agentsLoadSeq;
    const result = await fetchAdminAgents();
    if (seq !== agentsLoadSeq) return null;
    if (!result.ok) {
      set({ loaded: true, loadError: true });
      return result;
    }
    set((state) => {
      // 装载以服务端清单为真源,但保留在途本地占位项(装载竞态不冲掉
      // 用户已开工的未持久行);选中项在合并清单中则同步还原草稿
      const persisted = [
        ...state.agents.filter(
          (agent) =>
            agent.id.startsWith(LOCAL_ID_PREFIX) &&
            !result.data.some((item) => item.id === agent.id),
        ),
        ...result.data,
      ];
      const selected = persisted.find((agent) => agent.id === state.selectedId);
      return {
        agents: persisted,
        loaded: true,
        loadError: false,
        ...(selected ? { draft: selected } : {}),
      };
    });
    return result;
  },

  loadModelConfigs: async () => {
    const seq = ++modelConfigsLoadSeq;
    const result = await fetchAdminModelConfigs();
    if (seq !== modelConfigsLoadSeq) return null;
    if (!result.ok) {
      set({ modelConfigsLoadError: true });
      return result;
    }
    set({ modelConfigs: result.data, modelConfigsLoadError: false });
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

  createAgent: (placeholderName) => {
    const id = `${LOCAL_ID_PREFIX}${++localSeq}`;
    set({
      agents: [
        {
          id,
          name: placeholderName,
          systemPrompt: "",
          createdAt: "",
          editable: true,
          chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
        },
        ...get().agents,
      ],
      selectedId: id,
      draft: {
        id,
        name: placeholderName,
        systemPrompt: "",
        createdAt: "",
        editable: true,
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
        modelConfigId: "",
      },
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
    // 未持久占位项走创建(全量含 chatConfig 与模型绑定),其余走全量更新
    const modelConfigId = draft.modelConfigId ?? "";
    if (selected.id.startsWith(LOCAL_ID_PREFIX) || selected.createdAt === "") {
      const result = await fetchAdminCreateAgent({
        name: draft.name,
        systemPrompt: draft.systemPrompt,
        chatConfig: draft.chatConfig,
        modelConfigId,
      });
      if (!result.ok) {
        set({ saveError: true });
        return result;
      }
      const persistedId = result.data.id;
      set((state) => ({
        agents: state.agents.map((agent) =>
          agent.id === selectedId ? { ...agent, id: persistedId } : agent,
        ),
        selectedId: persistedId,
        draft: { ...draft, id: persistedId },
        saveError: false,
      }));
      void get().loadAgents();
      return result;
    }
    const result = await fetchAdminUpdateAgent(selected.id, {
      name: draft.name,
      systemPrompt: draft.systemPrompt,
      chatConfig: draft.chatConfig,
      modelConfigId,
    });
    if (!result.ok) {
      set({ saveError: true });
      return result;
    }
    set((state) => ({
      agents: state.agents.map((agent) =>
        agent.id === selectedId ? result.data : agent,
      ),
      draft: result.data,
      saveError: false,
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

  selectModelConfig: (configId) => {
    const config = get().modelConfigs.find((item) => item.id === configId);
    if (!config) return;
    set({
      selectedModelConfigId: configId,
      modelConfigDraft: {
        id: config.id,
        name: config.name,
        providerType: config.providerType,
        model: config.model,
        apiKey: "",
        baseUrl: config.baseUrl ?? "",
      },
      modelConfigSaveError: false,
      modelConfigFieldErrors: [],
    });
  },

  createModelConfig: (placeholderName) => {
    const id = `${MODEL_LOCAL_ID_PREFIX}${++modelLocalSeq}`;
    set({
      selectedModelConfigId: id,
      modelConfigDraft: {
        id,
        name: placeholderName,
        providerType: "",
        model: "",
        apiKey: "",
        baseUrl: "",
      },
      modelConfigSaveError: false,
      modelConfigFieldErrors: [],
    });
  },

  setModelConfigDraft: (draft) =>
    set({ modelConfigDraft: draft, modelConfigFieldErrors: [] }),

  saveModelConfigDraft: async () => {
    const { selectedModelConfigId, modelConfigDraft, modelConfigs } = get();
    const selected = modelConfigs.find(
      (item) => item.id === selectedModelConfigId,
    );
    const isPlaceholder =
      selectedModelConfigId !== null &&
      (selected === undefined ||
        selectedModelConfigId.startsWith(MODEL_LOCAL_ID_PREFIX));
    if (selectedModelConfigId === null || modelConfigDraft === null) {
      return null;
    }
    // 客户端提交门:必填字段逐项拦截,不发请求(apiKey 仅新建必填)
    const invalidKeys = invalidModelConfigDraftKeys(
      modelConfigDraft,
      isPlaceholder,
    );
    if (invalidKeys.length > 0) {
      set({ modelConfigFieldErrors: invalidKeys });
      return null;
    }
    const input = {
      name: modelConfigDraft.name,
      providerType: modelConfigDraft.providerType,
      model: modelConfigDraft.model,
      apiKey: modelConfigDraft.apiKey,
      baseUrl:
        modelConfigDraft.baseUrl === "" ? undefined : modelConfigDraft.baseUrl,
    };
    if (isPlaceholder) {
      const result = await fetchAdminCreateModelConfig(input);
      if (!result.ok) {
        set({ modelConfigSaveError: true });
        return result;
      }
      // 选中切持久 id 并以回执视图还原草稿(apiKey 恒空),重载清单对齐
      const view = result.data;
      set({
        selectedModelConfigId: view.id,
        modelConfigDraft: {
          id: view.id,
          name: view.name,
          providerType: view.providerType,
          model: view.model,
          apiKey: "",
          baseUrl: view.baseUrl ?? "",
        },
        modelConfigSaveError: false,
      });
      void get().loadModelConfigs();
      return result;
    }
    const result = await fetchAdminUpdateModelConfig(
      selectedModelConfigId,
      input,
    );
    if (!result.ok) {
      set({ modelConfigSaveError: true });
      return result;
    }
    set({ modelConfigSaveError: false });
    void get().loadModelConfigs();
    return result;
  },

  deleteModelConfig: async () => {
    const { selectedModelConfigId, modelConfigs } = get();
    const selected = modelConfigs.find(
      (item) => item.id === selectedModelConfigId,
    );
    if (!selected) return null;
    const clearSelected = {
      selectedModelConfigId: null,
      modelConfigDraft: null,
    };
    // 未持久占位项:无服务端资源,纯本地移除(判定与保存创建分支一致)
    if (selectedModelConfigId?.startsWith(MODEL_LOCAL_ID_PREFIX)) {
      set({ ...clearSelected, modelConfigDeleting: false });
      return { ok: true };
    }
    set({
      modelConfigDeleting: true,
      modelConfigDeleteError: false,
      modelConfigDeleteBlocked: false,
    });
    const result = await fetchAdminDeleteModelConfig(selectedModelConfigId!);
    if (!result.ok) {
      set({
        modelConfigDeleting: false,
        modelConfigDeleteError: true,
        modelConfigDeleteBlocked: result.error === AI_ERROR.MODEL_CONFIG_IN_USE,
      });
      return result;
    }
    set((state) => ({
      modelConfigs: state.modelConfigs.filter(
        (item) => item.id !== selectedModelConfigId,
      ),
      ...clearSelected,
      modelConfigDeleting: false,
    }));
    return result;
  },

  discardModelConfigDraft: () => {
    const { selectedModelConfigId, modelConfigs } = get();
    if (selectedModelConfigId === null) return;
    const config = modelConfigs.find(
      (item) => item.id === selectedModelConfigId,
    );
    if (!config) return;
    set({
      modelConfigDraft: {
        id: config.id,
        name: config.name,
        providerType: config.providerType,
        model: config.model,
        apiKey: "",
        baseUrl: config.baseUrl ?? "",
      },
      modelConfigSaveError: false,
      modelConfigFieldErrors: [],
    });
  },

  deleteAgent: async () => {
    const { agents, selectedId } = get();
    const selected = agents.find((agent) => agent.id === selectedId);
    if (!selected) return null;
    const clearSelected = {
      selectedId: null,
      draft: null,
    };
    // 未持久占位项:无服务端资源,纯本地移除(判定与保存创建分支一致)
    if (selected.id.startsWith(LOCAL_ID_PREFIX) || selected.createdAt === "") {
      set((state) => ({
        agents: state.agents.filter((agent) => agent.id !== selectedId),
        ...clearSelected,
        deleting: false,
        deleteError: false,
      }));
      return { ok: true };
    }
    set({ deleting: true, deleteError: false });
    const result = await fetchAdminDeleteAgent(selected.id);
    if (!result.ok) {
      set({ deleting: false, deleteError: true });
      return result;
    }
    set((state) => ({
      agents: state.agents.filter((agent) => agent.id !== selectedId),
      ...clearSelected,
      deleting: false,
    }));
    return result;
  },

  loadTools: async () => {
    // TODO: 取数装载与竞态守卫编排归实现轨
    return null;
  },

  selectTool: (toolId) => {
    const tool = get().tools.find((item) => item.id === toolId);
    if (!tool) return;
    set({
      selectedToolId: toolId,
      toolDraft: toolDraftFromView(tool),
      toolSaveError: false,
      toolFieldErrors: [],
    });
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
    // TODO: 客户端提交门(JSON 可变区折算、必填校验)与创建/更新分派归实现轨
    return null;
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
    // TODO: 启停编排归实现轨——启用直置;禁用先反查受影响名单,有绑定
    // 开确认弹窗,无绑定直接禁用
    void tool;
    void enabled;
    return null;
  },

  confirmKick: async () => {
    // TODO: 携带 confirmKick 提交禁用并收口弹窗,归实现轨
    return null;
  },

  cancelKick: () => set({ kickAgents: null }),

  loadAgentTools: async (agentId) => {
    // TODO: agent 当前工具集装载归实现轨
    void agentId;
    return null;
  },

  toggleAgentTool: (toolId, checked) =>
    set((state) => ({
      agentToolIds: checked
        ? [...state.agentToolIds, toolId]
        : state.agentToolIds.filter((id) => id !== toolId),
    })),

  persistAgentTools: async (agentId) => {
    // TODO: 整组替换提交与 agent 保存链集成归实现轨
    void agentId;
    return null;
  },
}));
