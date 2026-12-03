/**
 * chat 会话选择客户端持有层:agent/会话列表与选中目标;编排 action 调
 * 统一接口客户端端点词汇(chat),竞态守卫与装载落定内化;消息流状态归
 * useChat 托管(ADR-0031),不入本 store。
 */
import { create } from "zustand";

import {
  fetchChatAgents,
  fetchChatCreateSession,
  fetchChatSessions,
} from "@/api/chat";
import type { ApiErrorCode, ApiResult } from "@/common/error";
import type { ChatAgentView, ChatSessionView } from "@/app/api/chat/response";

/** 会话选择读域竞态守卫:单调序号,过期响应整体丢弃。 */
let sessionsLoadSeq = 0;

type ChatTarget = { agentId: string; sessionId: string };

type ChatState = {
  agents: ChatAgentView[];
  sessions: ChatSessionView[];
  target: ChatTarget | null;
  /** 首轮装载落定标记;无会话与列表为空共用空态呈现。 */
  loaded: boolean;
  /** 装载 agent/会话列表并默认选中首会话;返回末次契约结果(过期响应
      返回 null),失败分支由调用侧经失败分支策略分派。 */
  loadSessions: () => Promise<ApiResult<ChatSessionView[]> | null>;
  /** 选中目标落定(会话选择器)。 */
  selectTarget: (target: ChatTarget) => void;
  /** 创建会话:挂当前作用域 agent(最新创建),成功后重载清单并显式
      选中新会话;返回末次契约结果(无 agent 落空返回 null)。 */
  createSession: () => Promise<ApiResult<{ id: string }, ApiErrorCode> | null>;
};

export const useChatStore = create<ChatState>()((set, get) => ({
  agents: [],
  sessions: [],
  target: null,
  loaded: false,
  loadSessions: async () => {
    const seq = ++sessionsLoadSeq;
    const agentsResult = await fetchChatAgents();
    if (seq !== sessionsLoadSeq) return null;
    if (!agentsResult.ok) return agentsResult;
    // 种子脚本重复执行会多建 agent,取最新创建的一个作会话作用域
    const firstAgent = [...agentsResult.data].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    )[0];
    if (firstAgent === undefined) {
      set({
        agents: agentsResult.data,
        sessions: [],
        target: null,
        loaded: true,
      });
      return { ok: true, data: [] };
    }
    const sessionsResult = await fetchChatSessions(firstAgent.id);
    if (seq !== sessionsLoadSeq) return null;
    if (sessionsResult.ok) {
      const first = sessionsResult.data[0];
      set({
        agents: agentsResult.data,
        sessions: sessionsResult.data,
        target: first
          ? { agentId: firstAgent.id, sessionId: first.id }
          : null,
        loaded: true,
      });
    }
    return sessionsResult;
  },
  selectTarget: (target) => set({ target }),

  createSession: async () => {
    const { agents } = get();
    // 会话作用域与装载编排同源:取最新创建的 agent
    const firstAgent = [...agents].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    )[0];
    if (firstAgent === undefined) return null;
    const result = await fetchChatCreateSession(firstAgent.id);
    if (!result.ok) return result;
    await get().loadSessions();
    get().selectTarget({ agentId: firstAgent.id, sessionId: result.data.id });
    return result;
  },
}));
