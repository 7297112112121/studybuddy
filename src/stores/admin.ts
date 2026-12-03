/**
 * admin agent 管理面板客户端持有层:清单、选中与编辑草稿;编排 action
 * 调统一接口客户端端点词汇(admin),竞态守卫内化;保存走创建/更新
 * 双分支(本地未持久 id 走创建),失败置 saveError 由面板呈现。
 */
import { create } from "zustand";

import { fetchAdminAgents } from "@/api/admin";
import {
  fetchAdminCreateAgent,
  fetchAdminDeleteAgent,
  fetchAdminUpdateAgent,
} from "@/api/admin";
import type { ApiResult, ApiErrorCode } from "@/common/error";
import type { AdminAgentView } from "@/app/api/admin/response";

/** 清单读域竞态守卫:单调序号,过期响应整体丢弃。 */
let agentsLoadSeq = 0;

/** 本地未持久 agent id 前缀(创建保存前仅存在于客户端)。 */
const LOCAL_ID_PREFIX = "local-";
let localSeq = 0;

type AdminState = {
  agents: AdminAgentView[];
  selectedId: string | null;
  draftName: string;
  draftPrompt: string;
  saveError: boolean;
  /** 删除进行中标记:确认层确认钮据此禁用防双发。 */
  deleting: boolean;
  /** 删除失败标记:面板据此呈现失败条。 */
  deleteError: boolean;
  /** 名称必填前置校验标记:空名保存拦截时置位,输入变化即清除。 */
  nameError: boolean;
  /** 清单装载失败标记:面板据此呈现错误条与重试入口。 */
  loadError: boolean;
  /** 首轮装载落定标记;失败分支由调用侧经失败分支策略分派。 */
  loaded: boolean;
  /** 装载 agent 清单;返回末次契约结果(过期响应返回 null)。 */
  loadAgents: () => Promise<ApiResult<AdminAgentView[], ApiErrorCode> | null>;
  /** 选中 agent 并以其值还原编辑草稿。 */
  selectAgent: (agentId: string) => void;
  /** 创建占位项置顶(未持久,保存时走创建分支);占位名由调用方注入。 */
  createAgent: (placeholderName: string) => void;
  /** 编辑草稿写回。 */
  setDraftName: (value: string) => void;
  setDraftPrompt: (value: string) => void;
  /** 保存草稿:未持久项走创建,其余走更新;返回末次契约结果。 */
  saveDraft: () => Promise<ApiResult<{ id: string } | AdminAgentView, ApiErrorCode> | null>;
  /** 放弃草稿(还原选中项原值)。 */
  discardDraft: () => void;
  /** 删除当前选中项:未持久占位纯本地移除,持久项调删除端点(python 侧
   *  级联删其会话);成功或占位移除后清空选中与草稿,失败置 deleteError
   *  且清单保留,返回末次契约结果。 */
  deleteAgent: () => Promise<ApiResult<undefined, ApiErrorCode> | null>;
};

export const useAdminStore = create<AdminState>()((set, get) => ({
  agents: [],
  selectedId: null,
  draftName: "",
  draftPrompt: "",
  saveError: false,
  deleting: false,
  deleteError: false,
  nameError: false,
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
        ...(selected
          ? { draftName: selected.name, draftPrompt: selected.systemPrompt }
          : {}),
      };
    });
    return result;
  },

  selectAgent: (agentId) => {
    const agent = get().agents.find((item) => item.id === agentId);
    if (!agent) return;
    set({
      selectedId: agentId,
      draftName: agent.name,
      draftPrompt: agent.systemPrompt,
      saveError: false,
      nameError: false,
    });
  },

  createAgent: (placeholderName) => {
    const id = `${LOCAL_ID_PREFIX}${++localSeq}`;
    set((state) => ({
      agents: [
        {
          id,
          name: placeholderName,
          systemPrompt: "",
          createdAt: "",
          editable: true,
        },
        ...state.agents,
      ],
      selectedId: id,
      draftName: placeholderName,
      draftPrompt: "",
      saveError: false,
      nameError: false,
    }));
  },

  setDraftName: (value) => set({ draftName: value, nameError: false }),
  setDraftPrompt: (value) => set({ draftPrompt: value }),

  saveDraft: async () => {
    const { agents, selectedId, draftName, draftPrompt } = get();
    const selected = agents.find((agent) => agent.id === selectedId);
    if (!selected) return null;
    // 名称必填前置校验:空名不发请求,置位交面板字段级呈现
    if (draftName.trim() === "") {
      set({ nameError: true });
      return null;
    }
    // 创建分支:本地未持久项(占位 id 或空时间戳)走创建,成功后换持久
    // id 并重载清单;更新分支:就地写回更新后视图。两分支独立窄化。
    if (
      selected.id.startsWith(LOCAL_ID_PREFIX) ||
      selected.createdAt === ""
    ) {
      const result = await fetchAdminCreateAgent({
        name: draftName,
        systemPrompt: draftPrompt,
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
        saveError: false,
      }));
      void get().loadAgents();
      return result;
    }
    const result = await fetchAdminUpdateAgent(selected.id, {
      name: draftName,
      systemPrompt: draftPrompt,
    });
    if (!result.ok) {
      set({ saveError: true });
      return result;
    }
    set((state) => ({
      agents: state.agents.map((agent) =>
        agent.id === selectedId ? result.data : agent,
      ),
      saveError: false,
    }));
    return result;
  },

  discardDraft: () => {
    const { agents, selectedId } = get();
    const agent = agents.find((item) => item.id === selectedId);
    if (!agent) return;
    set({
      draftName: agent.name,
      draftPrompt: agent.systemPrompt,
      saveError: false,
      nameError: false,
    });
  },

  deleteAgent: async () => {
    const { agents, selectedId } = get();
    const selected = agents.find((agent) => agent.id === selectedId);
    if (!selected) return null;
    const clearSelected = {
      selectedId: null,
      draftName: "",
      draftPrompt: "",
    };
    // 未持久占位项:无服务端资源,纯本地移除(判定与保存创建分支一致)
    if (
      selected.id.startsWith(LOCAL_ID_PREFIX) ||
      selected.createdAt === ""
    ) {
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
