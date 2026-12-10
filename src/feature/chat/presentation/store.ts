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
import type { ApiErrorCode, ApiResult } from "@/config/error";
import type { ChatAgentView } from "@/feature/chat/validation";

/** agent 与会话读域竞态守卫:单调序号,过期响应整体丢弃;selectAgent/
    loadAgents 共域(selectAgent 发起即视为新一轮装载)。 */
let loadSeq = 0;

type ChatTarget = { agentId: string; sessionId: string };

type ChatState = {
  agents: ChatAgentView[];
  /** 当前选定 agent;装载默认落最新创建的一个,用户经下拉改选。 */
  selectedAgentId: string | null;
  /** 聊天目标:选定 agent 名下最近会话,无会话自动创建后落定。 */
  target: ChatTarget | null;
  /** 首轮装载落定标记;agent 清单为空的空态与装载中共用 loaded 判定。 */
  loaded: boolean;
  /** 装载 agent 清单并默认选定最新创建 agent;返回末次契约结果(过期响应
      返回 null),失败分支由调用侧经失败分支策略分派。 */
  loadAgents: () => Promise<ApiResult<ChatAgentView[], ApiErrorCode> | null>;
  /** 选定 agent 并解析聊天目标(最近会话,无会话自动创建);返回末次契约
      结果(过期响应返回 null),失败分支由调用侧经失败分支策略分派。 */
  selectAgent: (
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
