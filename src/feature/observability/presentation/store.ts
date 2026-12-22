/**
 * 观测页客户端持有层:会话列表、当前选中会话与调用记录读域状态,
 * 编排 action 调统一接口客户端请求层;竞态守卫内化。
 */
import { create } from "zustand";

import {
  fetchObservabilitySessionCalls,
  fetchObservabilitySessions,
} from "@/feature/observability/requests";
import type {
  ObservabilitySessionCallsView,
  ObservabilitySessionView,
} from "@/feature/observability/validation";

export type ObservabilityLoadStatus =
  "idle" | "loading" | "ready" | "error" | "notFound";

export type ObservabilityState = {
  sessions: ObservabilitySessionView[];
  sessionsStatus: ObservabilityLoadStatus;
  selectedSessionId: string | null;
  sessionCalls: ObservabilitySessionCallsView | null;
  callsStatus: ObservabilityLoadStatus;
  loadSessions: () => Promise<void>;
  selectSession: (sessionId: string) => Promise<void>;
};

let sessionsLoadSeq = 0;
let callsLoadSeq = 0;

export const useObservabilityStore = create<ObservabilityState>()((set) => ({
  sessions: [],
  sessionsStatus: "idle",
  selectedSessionId: null,
  sessionCalls: null,
  callsStatus: "idle",

  loadSessions: async () => {
    const seq = ++sessionsLoadSeq;
    set({ sessionsStatus: "loading" });
    const result = await fetchObservabilitySessions();
    if (seq !== sessionsLoadSeq) return;
    if (!result.ok) {
      set({ sessionsStatus: "error" });
      return;
    }
    set({ sessions: result.data, sessionsStatus: "ready" });
  },

  selectSession: async (sessionId) => {
    const seq = ++callsLoadSeq;
    set({
      selectedSessionId: sessionId,
      sessionCalls: null,
      callsStatus: "loading",
    });
    const result = await fetchObservabilitySessionCalls(sessionId);
    if (seq !== callsLoadSeq) return;
    if (!result.ok) {
      set({
        sessionCalls: null,
        callsStatus: result.error === "NOT_FOUND" ? "notFound" : "error",
      });
      return;
    }
    set({ sessionCalls: result.data, callsStatus: "ready" });
  },
}));
