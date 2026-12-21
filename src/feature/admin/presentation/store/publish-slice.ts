import type { StateCreator } from "zustand";

import { fetchAdminSetAgentPublish } from "@/feature/agent-publish/requests";
import type { AdminAgentsState, PublishSlice } from "./types";

/** 发布/取消发布切片:风险弹窗待变更目标态与确认提交编排。 */
export const createPublishSlice: StateCreator<
  AdminAgentsState,
  [],
  [],
  PublishSlice
> = (set, get) => ({
  publishing: false,
  publishError: false,
  publishErrorCode: null,
  pendingPublish: null,

  requestPublish: (published) => {
    const { agents, selectedId } = get();
    const selected = agents.find((agent) => agent.id === selectedId);
    if (!selected) {
      throw new Error("未选中项不可发布");
    }
    // 仅开弹窗不提交,目标态交弹窗承载
    set({
      pendingPublish: published,
      publishError: false,
      publishErrorCode: null,
    });
  },

  confirmPublish: async () => {
    const { agents, selectedId, pendingPublish } = get();
    const selected = agents.find((agent) => agent.id === selectedId);
    if (!selected || pendingPublish === null) return null;
    set({ publishing: true, publishError: false, publishErrorCode: null });
    // 幂等无效果:重复确认服务端无二次效果;不级联清理既有会话
    const result = await fetchAdminSetAgentPublish(selected.id, {
      published: pendingPublish,
    });
    if (!result.ok) {
      // 失败留弹窗重试:错误码随行,弹窗内按码呈现具体原因
      set({
        publishing: false,
        publishError: true,
        publishErrorCode: result.error,
      });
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

  cancelPublish: () =>
    set({ pendingPublish: null, publishError: false, publishErrorCode: null }),
});
