/**
 * admin 客户端持有层:agent 清单与编辑草稿(整表单受控);编排 action 调
 * 统一接口客户端端点词汇(admin),竞态守卫与装载落定内化。
 */
import { create } from "zustand";

import {
  fetchAdminAgents,
  fetchAdminCreateAgent,
  fetchAdminDeleteAgent,
  fetchAdminUpdateAgent,
} from "@/feature/admin/requests";
import {
  fetchAdminCreateModelConfig,
  fetchAdminDeleteModelConfig,
  fetchAdminModelConfigs,
  fetchAdminUpdateModelConfig,
} from "@/feature/model-config/requests";
import {
  fetchAdminAgentTools,
  fetchAdminCreateTool,
  fetchAdminSetToolState,
  fetchAdminToolAffectedAgents,
  fetchAdminTools,
  fetchAdminUpdateAgentTools,
  fetchAdminUpdateTool,
} from "@/feature/tool/requests";
import {
  fetchAdminAgentGuidance,
  fetchAdminSetAgentGuidance,
} from "@/feature/agent-guidance/requests";
import { fetchAdminSetAgentPublish } from "@/feature/agent-publish/requests";
import {
  fetchAdminCreatePosition,
  fetchAdminDeletePosition,
  fetchAdminPositions,
  fetchAdminUpdatePosition,
} from "@/feature/position/requests";
import { AI_ERROR, type AiErrorCode } from "@/share/ai/error";
import type { AdminAgentGuidanceView } from "@/feature/agent-guidance/validation";
import type {
  AdminAgentToolsView,
  AdminAgentView,
} from "@/feature/admin/validation";
import type { AdminToolView } from "@/feature/tool/validation";
import type { ModelConfigView } from "@/feature/model-config/validation";
import type { PositionView } from "@/feature/position/validation";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  AGENT_CHAT_CONFIG_DEFAULTS,
  invalidAgentDraftKeys,
} from "@/feature/admin/domain/agent-config";
import {
  invalidModelConfigDraftKeys,
  type ModelConfigDraft,
} from "@/feature/model-config/domain/model-config-draft";
import {
  invalidPositionDraftKeys,
  type PositionDraft,
} from "@/feature/position/domain/position-draft";
import {
  EMPTY_TOOL_DRAFT,
  invalidToolDraftKeys,
  toolDraftFromView,
  toolDraftToConnectionConfig,
  type ToolDraft,
} from "@/feature/tool/domain/tool-draft";

/** 清单读域竞态守卫:单调序号,过期响应整体丢弃。 */
let agentsLoadSeq = 0;

/** 模型配置清单读域竞态守卫:单调序号,过期响应整体丢弃。 */
let modelConfigsLoadSeq = 0;

/** 工具清单读域竞态守卫:单调序号,过期响应整体丢弃。 */
let toolsLoadSeq = 0;

/** 本地未持久 agent id 前缀(创建保存前仅存在于客户端)。 */
export const LOCAL_ID_PREFIX = "local-";
let localSeq = 0;

/** 本地未持久模型配置 id 前缀(判定与 agent 占位一致)。 */
const MODEL_LOCAL_ID_PREFIX = "model-local-";
let modelLocalSeq = 0;

/** 本地未持久工具 id 前缀(新建保存前仅存在于客户端)。 */
const TOOL_LOCAL_ID_PREFIX = "tool-local-";
let toolLocalSeq = 0;

/** 职位清单读域竞态守卫:单调序号,过期响应整体丢弃。 */
let positionsLoadSeq = 0;

/** 本地未持久职位 id 前缀(判定与 agent 占位一致)。 */
const POSITION_LOCAL_ID_PREFIX = "pos-local-";
let positionLocalSeq = 0;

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
      框架 PATCH 语义按提交字段合并);成功后随单整组提交工具集
      (persistAgentTools),工具集提交失败仅置 saveError 不改返回契约。 */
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
  /** 禁用确认弹窗承载的待禁用工具 id(弹窗只承载单个工具,与选中态解耦)。 */
  pendingKickToolId: string | null;
  /** 当前选中 agent 的工具集草稿(复选选中态,整组替换提交)。 */
  agentToolIds: string[];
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
  // ── 引导配置域(agent 设置区段;主动发问开关与开头提示词) ──
  /** 当前选中 agent 的引导配置草稿(未装载为 null)。 */
  guidanceDraft: AdminAgentGuidanceView | null;
  /** 引导配置装载基线(修改高亮与放弃还原的还原点)。 */
  guidanceBaseline: AdminAgentGuidanceView | null;
  /** 引导配置提交门拦截字段键集合。 */
  guidanceFieldErrors: string[];
  /** 引导配置装载失败标记。 */
  guidanceLoadError: boolean;
  /** 装载指定 agent 当前引导配置(回显数据源,baseline 与草稿同步写)。 */
  loadAgentGuidance: (
    agentId: string,
  ) => Promise<ApiResult<AdminAgentGuidanceView, ApiErrorCode> | null>;
  /** 引导配置草稿整对象写回。 */
  setGuidanceDraft: (view: AdminAgentGuidanceView) => void;
  /** 引导配置提交(agent 保存链集成点):启用未填提示词走提交门拦截
      (不发请求);关闭态仅提交开关,服务端置空提示词。 */
  persistAgentGuidance: (
    agentId: string,
  ) => Promise<ApiResult<undefined, ApiErrorCode | AiErrorCode> | null>;
  // ── 发布域(agent 面板;BR-05 风险弹窗为唯一触发通道) ──
  /** 发布/取消发布请求在途:弹窗确认钮禁用防双发。 */
  publishing: boolean;
  /** 发布操作失败标记:风险弹窗内呈现失败条(BR-05)。 */
  publishError: boolean;
  /** 风险弹窗承载的待变更发布态(true=发布/false=取消;null 即弹窗关)。 */
  pendingPublish: boolean | null;
  /** 发起发布/取消发布(未持久占位拦截;仅开弹窗,不提交)。 */
  requestPublish: (published: boolean) => void;
  /** 确认风险弹窗:提交发布状态变更(BR-05 确认后唯一触发通道;写端点
      成功无载荷)。 */
  confirmPublish: () => Promise<ApiResult<undefined, ApiErrorCode> | null>;
  /** 取消风险弹窗:状态不变(BR-05/AC-3)。 */
  cancelPublish: () => void;
  // ── 职位域(职位管理页) ──
  /** 职位清单。 */
  positions: PositionView[];
  /** 职位清单装载失败标记。 */
  positionsLoadError: boolean;
  /** 职位页选中项 id(未持久占位含 pos-local- 前缀)。 */
  selectedPositionId: string | null;
  /** 职位表单草稿。 */
  positionDraft: PositionDraft | null;
  /** 职位保存校验失败字段键集合。 */
  positionFieldErrors: string[];
  /** 职位保存失败标记。 */
  positionSaveError: boolean;
  /** 职位删除进行中标记。 */
  positionDeleting: boolean;
  /** 职位删除失败标记。 */
  positionDeleteError: boolean;
  /** 装载职位清单;返回末次契约结果。 */
  loadPositions: () => Promise<ApiResult<PositionView[], ApiErrorCode> | null>;
  /** 选中职位并以全量值还原表单草稿。 */
  selectPosition: (positionId: string) => void;
  /** 创建职位占位项(未持久,保存走创建分支)。 */
  createPosition: (placeholderName: string) => void;
  /** 职位草稿整对象写回。 */
  setPositionDraft: (draft: PositionDraft) => void;
  /** 保存职位草稿:未持久占位走创建,其余走更新(缺省合并);客户端提交
      门不过不发请求,成功后重载清单。 */
  savePositionDraft: () => Promise<ApiResult<
    PositionView,
    ApiErrorCode
  > | null>;
  /** 放弃职位草稿(还原选中项全量原值)。 */
  discardPositionDraft: () => void;
  /** 删除当前选中职位:未持久占位纯本地移除,持久项调删除端点(硬删,
      不追溯已创建用户级角色);失败置 positionDeleteError 且清单保留。 */
  deletePosition: () => Promise<ApiResult<undefined, ApiErrorCode> | null>;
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
  pendingKickToolId: null,
  agentToolIds: [],
  guidanceDraft: null,
  guidanceBaseline: null,
  guidanceFieldErrors: [],
  guidanceLoadError: false,
  publishing: false,
  publishError: false,
  pendingPublish: null,
  positions: [],
  positionsLoadError: false,
  selectedPositionId: null,
  positionDraft: null,
  positionFieldErrors: [],
  positionSaveError: false,
  positionDeleting: false,
  positionDeleteError: false,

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
    // 引导配置草稿随选中清空,装载回显由 loadAgentGuidance 落定(防串号闪现)
    set({
      selectedId: agentId,
      draft: agent,
      saveError: false,
      fieldErrors: [],
      guidanceDraft: null,
      guidanceFieldErrors: [],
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
          // 新建占位即未发布,保存前不出现在用户角色列表
          published: false,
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
        published: false,
      },
      // 新建占位引导配置为未配置基线,保存落定后随保存链提交
      guidanceBaseline: { proactiveOnboarding: false, openingPrompt: null },
      guidanceDraft: { proactiveOnboarding: false, openingPrompt: null },
      guidanceFieldErrors: [],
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
      // 工具集与引导配置随保存链式提交,提交失败不掩盖保存结果,仅置
      // saveError;引导草稿未装载(null)视为跳过不判失败
      const toolsResult = await get().persistAgentTools(persistedId);
      const guidanceResult = await get().persistAgentGuidance(persistedId);
      set((state) => ({
        agents: state.agents.map((agent) =>
          agent.id === selectedId ? { ...agent, id: persistedId } : agent,
        ),
        selectedId: persistedId,
        draft: { ...draft, id: persistedId },
        saveError:
          toolsResult === null ||
          !toolsResult.ok ||
          (guidanceResult !== null && !guidanceResult.ok),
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
    const toolsResult = await get().persistAgentTools(selected.id);
    const guidanceResult = await get().persistAgentGuidance(selected.id);
    set((state) => ({
      agents: state.agents.map((agent) =>
        agent.id === selectedId ? result.data : agent,
      ),
      draft: result.data,
      saveError:
        toolsResult === null ||
        !toolsResult.ok ||
        (guidanceResult !== null && !guidanceResult.ok),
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
      guidanceDraft: get().guidanceBaseline,
      guidanceFieldErrors: [],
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

  loadAgentGuidance: async (agentId) => {
    const result = await fetchAdminAgentGuidance(agentId);
    if (!result.ok) {
      set({ guidanceLoadError: true });
      return result;
    }
    set({
      guidanceBaseline: result.data,
      guidanceDraft: result.data,
      guidanceLoadError: false,
      guidanceFieldErrors: [],
    });
    return result;
  },

  setGuidanceDraft: (view) => set({ guidanceDraft: view }),

  persistAgentGuidance: async (agentId) => {
    const draft = get().guidanceDraft;
    if (draft === null) return null;
    // 提交门:启用而未填提示词拦截就地呈现,不发请求(启用即须有话可装配)
    if (
      draft.proactiveOnboarding &&
      (draft.openingPrompt === null || draft.openingPrompt.trim() === "")
    ) {
      set({ guidanceFieldErrors: ["openingPrompt"] });
      return null;
    }
    const body = draft.proactiveOnboarding
      ? {
          proactiveOnboarding: true,
          openingPrompt: draft.openingPrompt?.trim(),
        }
      : { proactiveOnboarding: false };
    const result = await fetchAdminSetAgentGuidance(agentId, body);
    if (!result.ok) return result;
    // 成功即基线前移(真源在服务端,重开页面经读端点对齐)
    set((state) => ({
      guidanceBaseline: state.guidanceDraft,
      guidanceFieldErrors: [],
    }));
    return result;
  },

  // ── 发布域(BR-05:风险弹窗为唯一触发通道) ──

  requestPublish: (published) => {
    const { agents, selectedId } = get();
    const selected = agents.find((agent) => agent.id === selectedId);
    // 未持久占位无服务端资源,不可发布(判定与保存创建分支一致);
    // 面板已隐藏其发布钮,此 throw 为防御性不变量
    if (
      !selected ||
      selected.id.startsWith(LOCAL_ID_PREFIX) ||
      selected.createdAt === ""
    ) {
      throw new Error("未持久占位不可发布");
    }
    // 仅开弹窗不提交,目标态交弹窗承载
    set({ pendingPublish: published, publishError: false });
  },

  confirmPublish: async () => {
    const { agents, selectedId, pendingPublish } = get();
    const selected = agents.find((agent) => agent.id === selectedId);
    if (!selected || pendingPublish === null) return null;
    set({ publishing: true, publishError: false });
    // 幂等无效果:重复确认服务端无二次效果;禁止级联清理既有会话(BR-06)
    const result = await fetchAdminSetAgentPublish(selected.id, {
      published: pendingPublish,
    });
    if (!result.ok) {
      // 失败留弹窗重试(BR-05「操作没有成功,请重试」)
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

  // ── 职位域(职位管理页) ──

  loadPositions: async () => {
    const seq = ++positionsLoadSeq;
    const result = await fetchAdminPositions();
    if (seq !== positionsLoadSeq) return null;
    if (!result.ok) {
      set({ positionsLoadError: true });
      return result;
    }
    set({ positions: result.data, positionsLoadError: false });
    return result;
  },

  selectPosition: (positionId) => {
    const position = get().positions.find((item) => item.id === positionId);
    if (!position) return;
    set({
      selectedPositionId: positionId,
      positionDraft: {
        id: position.id,
        name: position.name,
        basePrompt: position.basePrompt,
      },
      positionSaveError: false,
      positionFieldErrors: [],
    });
  },

  createPosition: (placeholderName) => {
    const id = `${POSITION_LOCAL_ID_PREFIX}${++positionLocalSeq}`;
    set({
      positions: [
        {
          id,
          name: placeholderName,
          basePrompt: "",
          createdAt: "",
          updatedAt: "",
        },
        ...get().positions,
      ],
      selectedPositionId: id,
      positionDraft: { id, name: placeholderName, basePrompt: "" },
      positionSaveError: false,
      positionFieldErrors: [],
    });
  },

  setPositionDraft: (draft) =>
    set({ positionDraft: draft, positionFieldErrors: [] }),

  savePositionDraft: async () => {
    const { positions, selectedPositionId, positionDraft } = get();
    const selected = positions.find((item) => item.id === selectedPositionId);
    if (selectedPositionId === null || positionDraft === null || !selected) {
      return null;
    }
    // 客户端提交门(BR-02/BR-03):界限不过逐字段拦截,不发请求
    const invalidKeys = invalidPositionDraftKeys(positionDraft);
    if (invalidKeys.length > 0) {
      set({ positionFieldErrors: invalidKeys });
      return null;
    }
    const input = {
      name: positionDraft.name,
      basePrompt: positionDraft.basePrompt,
    };
    // 未持久占位走创建(重名归一 INVALID_INPUT 呈现),其余走更新
    const isPlaceholder =
      selectedPositionId.startsWith(POSITION_LOCAL_ID_PREFIX) ||
      selected.createdAt === "";
    const result = isPlaceholder
      ? await fetchAdminCreatePosition(input)
      : await fetchAdminUpdatePosition(selectedPositionId, input);
    if (!result.ok) {
      set({ positionSaveError: true });
      return result;
    }
    set({ positionSaveError: false });
    // 成功后重载清单对齐服务端真源(名称唯一裁决在服务端)
    void get().loadPositions();
    return result;
  },

  discardPositionDraft: () => {
    const { positions, selectedPositionId } = get();
    const position = positions.find((item) => item.id === selectedPositionId);
    if (!position) return;
    set({
      positionDraft: {
        id: position.id,
        name: position.name,
        basePrompt: position.basePrompt,
      },
      positionSaveError: false,
      positionFieldErrors: [],
    });
  },

  deletePosition: async () => {
    const { positions, selectedPositionId } = get();
    const selected = positions.find((item) => item.id === selectedPositionId);
    if (!selected) return null;
    const clearSelected = {
      selectedPositionId: null,
      positionDraft: null,
    };
    // 未持久占位项:无服务端资源,纯本地移除(判定与保存创建分支一致)
    if (
      selectedPositionId?.startsWith(POSITION_LOCAL_ID_PREFIX) ||
      selected.createdAt === ""
    ) {
      set((state) => ({
        positions: state.positions.filter(
          (item) => item.id !== selectedPositionId,
        ),
        ...clearSelected,
        positionDeleting: false,
        positionDeleteError: false,
      }));
      return { ok: true };
    }
    set({ positionDeleting: true, positionDeleteError: false });
    // 硬删即移出清单,不追溯已创建用户级角色(C-03);行未命中归一 NOT_FOUND
    const result = await fetchAdminDeletePosition(selectedPositionId!);
    if (!result.ok) {
      set({ positionDeleting: false, positionDeleteError: true });
      return result;
    }
    set((state) => ({
      positions: state.positions.filter(
        (item) => item.id !== selectedPositionId,
      ),
      ...clearSelected,
      positionDeleting: false,
    }));
    return result;
  },
}));
