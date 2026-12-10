/**
 * chat 会话选择客户端持有层:agent 清单与选中目标;编排 action 调统一接口
 * 客户端端点词汇(chat),竞态守卫与装载落定内化,选中 agent 无会话时自动
 * 创建会话(服务端默认装配模型);消息流状态归 useChat 托管,不入本 store。
 */
import { create } from "zustand";

import {
  fetchChatAgents,
  fetchChatCreateSession,
  fetchChatSessions,
} from "@/feature/chat/requests";
import {
  fetchChatUserRoles,
  fetchChatUserRoleDelete,
  fetchChatUserRoleUpdate,
  fetchChatUserRoleUpsert,
} from "@/feature/user-role/requests";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import type { ChatAgentView } from "@/feature/chat/validation";
import type { UserRoleUpdateInput, UserRoleUpsertInput, UserRoleView } from "@/feature/user-role/validation";

/** agent 与会话读域竞态守卫:单调序号,过期响应整体丢弃;selectAgent/
    loadAgents 共域(selectAgent 发起即视为新一轮装载)。 */
let loadSeq = 0;

/** 用户级角色清单独立竞态守卫:与 agent/会话装载并行发起互不冲销,
    刷新(创建/修改/删除后)亦走本序号。 */
let userRolesLoadSeq = 0;

type ChatTarget = { agentId: string; sessionId: string };

type ChatState = {
  agents: ChatAgentView[];
  /** 当前选定 agent;装载默认落最新创建的一个,用户经下拉改选。 */
  selectedAgentId: string | null;
  /** 聊天目标:选定 agent 名下最近会话,无会话自动创建后落定。 */
  target: ChatTarget | null;
  /** 首轮装载落定标记;agent 清单为空的空态与装载中共用 loaded 判定。 */
  loaded: boolean;
  /** 用户级角色清单(归属用户,后端过滤 BR-03);角色列表用户段数据源。 */
  userRoles: UserRoleView[];
  /** 装载 agent 清单并默认选定最新创建 agent;返回末次契约结果(过期响应
      返回 null),失败分支由调用侧经失败分支策略分派。 */
  loadAgents: () => Promise<ApiResult<ChatAgentView[], ApiErrorCode> | null>;
  /** 装载用户级角色清单(读端点词汇 chatUserRoles);创建/修改/删除成功
      后重取刷新列表亦走本 action。 */
  loadUserRoles: () => Promise<ApiResult<UserRoleView[], ApiErrorCode> | null>;
  /** 选定 agent 并解析聊天目标(最近会话,无会话自动创建);返回末次契约
      结果(过期响应返回 null),失败分支由调用侧经失败分支策略分派。 */
  selectAgent: (
    agentId: string,
  ) => Promise<ApiResult<undefined, ApiErrorCode> | null>;
  /** 确认初稿:调创建端点(同职位再创建由后端转修改 BR-04),成功后重取
      清单;返回末次契约结果,失败分支由调用侧分派(BR-07 文案位)。 */
  submitUserRoleDraft: (
    input: UserRoleUpsertInput,
  ) => Promise<ApiResult<UserRoleView, ApiErrorCode> | null>;
  /** 确认修改:调修改端点,成功后重取清单(BR-06 下一轮即按新设定)。 */
  updateUserRole: (
    agentId: string,
    input: UserRoleUpdateInput,
  ) => Promise<ApiResult<UserRoleView, ApiErrorCode> | null>;
  /** 确认删除:调删除端点(框架级联删全部会话 BR-05),成功后重取清单。 */
  deleteUserRole: (
    agentId: string,
  ) => Promise<ApiResult<undefined, ApiErrorCode> | null>;
};

export const useChatStore = create<ChatState>()((set) => {
  /** 聊天目标解析:选定 agent 名下取最近会话,无会话自动创建(服务端默认
      装配模型)后落定;seq 为调用方竞态序号,过期响应整体丢弃。 */
  async function resolveTarget(
    agentId: string,
    seq: number,
  ): Promise<ApiResult<undefined, ApiErrorCode> | null> {
    const sessionsResult = await fetchChatSessions(agentId);
    if (seq !== loadSeq) return null;
    if (!sessionsResult.ok) return sessionsResult;
    const recent = sessionsResult.data[0];
    if (recent !== undefined) {
      set({ target: { agentId, sessionId: recent.id } });
      return { ok: true };
    }
    const createResult = await fetchChatCreateSession(agentId);
    if (seq !== loadSeq) return null;
    if (!createResult.ok) return createResult;
    set({ target: { agentId, sessionId: createResult.data.id } });
    return { ok: true };
  }

  return {
    agents: [],
    selectedAgentId: null,
    target: null,
    loaded: false,
    userRoles: [],

    loadUserRoles: async () => {
      const seq = ++userRolesLoadSeq;
      const result = await fetchChatUserRoles();
      if (seq !== userRolesLoadSeq) return null;
      if (result.ok) {
        set({ userRoles: result.data });
      }
      return result;
    },

    submitUserRoleDraft: async (input) => {
      const result = await fetchChatUserRoleUpsert(input);
      // 成功即重取清单刷新(BR-04 同职位转修改后的列表以新名称呈现);
      // 失败原样返回不刷新,由调用侧呈现 BR-07 文案
      if (result.ok) {
        await useChatStore.getState().loadUserRoles();
      }
      return result;
    },

    updateUserRole: async (agentId, input) => {
      const result = await fetchChatUserRoleUpdate(agentId, input);
      if (result.ok) {
        await useChatStore.getState().loadUserRoles();
      }
      return result;
    },

    deleteUserRole: async (agentId) => {
      const result = await fetchChatUserRoleDelete(agentId);
      if (result.ok) {
        await useChatStore.getState().loadUserRoles();
      }
      return result;
    },

    loadAgents: async () => {
      const seq = ++loadSeq;
      const agentsResult = await fetchChatAgents();
      if (seq !== loadSeq) return null;
      if (!agentsResult.ok) return agentsResult;
      const agents = agentsResult.data;
      if (agents.length === 0) {
        set({ agents, selectedAgentId: null, target: null, loaded: true });
        return agentsResult;
      }
      // 种子脚本重复执行会多建 agent,默认作用域取最新创建的一个
      const latest = [...agents].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      )[0];
      set({ agents, selectedAgentId: latest.id });
      const resolved = await resolveTarget(latest.id, seq);
      if (resolved === null) return null;
      if (resolved.ok) {
        set({ loaded: true });
      }
      return resolved.ok ? agentsResult : resolved;
    },

    selectAgent: async (agentId) => {
      const seq = ++loadSeq;
      set({ selectedAgentId: agentId });
      return resolveTarget(agentId, seq);
    },
  };
});
