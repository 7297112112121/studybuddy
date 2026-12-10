/**
 * admin agent 配置客户端持有层:agent 清单与编辑草稿(整表单受控)、引导
 * 配置段、agent 工具集绑定段与发布段;编排 action 调统一接口客户端端点
 * 词汇,竞态守卫与装载落定内化。引导/发布/工具绑定生命周期绑定 agent
 * 选中与保存链(saveDraft 链式提交),与 agent 清单同一持有层。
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
import {
  fetchAdminAgentGuidance,
  fetchAdminSetAgentGuidance,
} from "@/feature/agent-guidance/requests";
import { fetchAdminSetAgentPublish } from "@/feature/agent-publish/requests";
import { type AiErrorCode } from "@/share/ai/error";
import type { AdminAgentGuidanceView } from "@/feature/agent-guidance/validation";
import type {
  AdminAgentToolsView,
  AdminAgentView,
} from "@/feature/admin/validation";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  AGENT_CHAT_CONFIG_DEFAULTS,
  invalidAgentDraftKeys,
} from "@/feature/admin/domain/agent-config";

/** 清单读域竞态守卫:单调序号,过期响应整体丢弃。 */
let agentsLoadSeq = 0;

/** 本地未持久 agent id 前缀(创建保存前仅存在于客户端)。 */
export const LOCAL_ID_PREFIX = "local-";
let localSeq = 0;

type AdminAgentsState = {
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
  /** 当前选中 agent 的工具集草稿(复选选中态,整组替换提交)。 */
  agentToolIds: string[];
  /** 当前选中 agent 的引导配置草稿(未装载为 null)。 */
  guidanceDraft: AdminAgentGuidanceView | null;
  /** 引导配置装载基线(修改高亮与放弃还原的还原点)。 */
  guidanceBaseline: AdminAgentGuidanceView | null;
  /** 引导配置提交门拦截字段键集合。 */
  guidanceFieldErrors: string[];
  /** 引导配置装载失败标记。 */
  guidanceLoadError: boolean;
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
  /** 创建占位项置顶(未持久,保存时走创建分支),配置区按框架默认值预填。 */
  createAgent: (placeholderName: string) => void;
  /** 编辑草稿整对象写回。 */
  setDraft: (draft: AdminAgentView) => void;
  /** 保存草稿:未持久项走创建,其余走全量更新(嵌套 chatConfig 一并提交,
      框架 PATCH 语义按提交字段合并);成功后随单整组提交工具集
      (persistAgentTools)与引导配置(persistAgentGuidance),链式提交失败
      仅置 saveError 不改返回契约。 */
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
  /** 发起发布/取消发布(未持久占位拦截;仅开弹窗,不提交)。 */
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
  deleting: false,
  deleteError: false,
  fieldErrors: [],
  loadError: false,
  loaded: false,
  agentToolIds: [],
  guidanceDraft: null,
  guidanceBaseline: null,
  guidanceFieldErrors: [],
  guidanceLoadError: false,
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
