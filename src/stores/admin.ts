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
} from "@/api/admin";
import type { AdminAgentView } from "@/app/api/admin/response";
import type { ApiErrorCode, ApiResult } from "@/common/error";
import {
  AGENT_CHAT_CONFIG_DEFAULTS,
  invalidAgentDraftKeys,
} from "@/features/admin/utils";

/** 清单读域竞态守卫:单调序号,过期响应整体丢弃。 */
let agentsLoadSeq = 0;

/** 本地未持久 agent id 前缀(创建保存前仅存在于客户端)。 */
const LOCAL_ID_PREFIX = "local-";
let localSeq = 0;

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
  /** 装载 agent 清单;返回末次契约结果(过期响应返回 null)。 */
  loadAgents: () => Promise<ApiResult<AdminAgentView[], ApiErrorCode> | null>;
  /** 选中 agent 并以其全量值还原编辑草稿。 */
  selectAgent: (agentId: string) => void;
  /** 创建占位项置顶(未持久,保存时走创建分支),配置区按框架默认值预填。 */
  createAgent: (placeholderName: string) => void;
  /** 编辑草稿整对象写回。 */
  setDraft: (draft: AdminAgentView) => void;
  /** 保存草稿:未持久项走创建,其余走全量更新(嵌套 chatConfig 一并提交,
      框架 PATCH 语义按提交字段合并);返回末次契约结果。 */
  saveDraft: () => Promise<
    ApiResult<{ id: string } | AdminAgentView, ApiErrorCode> | null
  >;
  /** 放弃草稿(还原选中项全量原值)。 */
  discardDraft: () => void;
  /** 删除当前选中项:未持久占位纯本地移除,持久项调删除端点(python 侧
   *  级联删其会话);成功或占位移除后清空选中与草稿,失败置 deleteError
   *  且清单保留,返回末次契约结果。 */
  deleteAgent: () => Promise<ApiResult<undefined, ApiErrorCode> | null>;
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

  loadAgents: async () => {
    const seq = ++agentsLoadSeq;
    const result = await fetchAdminAgents();
    if (seq !== agentsLoadSeq) return null;
    if (!result.ok) {
      set({ loaded: true, loadError: true });
      return result;
    }
    set((state) => {
      // 过滤本地占位项:装载以服务端清单为真源
      const persisted = result.data;
      const selected = persisted.find(
        (agent) => agent.id === state.selectedId,
      );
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
    // 未持久占位项走创建(全量含 chatConfig),其余走全量更新
    if (selected.id.startsWith(LOCAL_ID_PREFIX) || selected.createdAt === "") {
      const result = await fetchAdminCreateAgent({
        name: draft.name,
        systemPrompt: draft.systemPrompt,
        chatConfig: draft.chatConfig,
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
}));
