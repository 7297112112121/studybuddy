import type { StateCreator } from "zustand";

import {
  EMPTY_TOOL_DRAFT,
  invalidToolDraftKeys,
  toolDraftFromView,
  toolDraftToConnectionConfig,
} from "@/feature/tool/domain/tool-draft";
import {
  fetchAdminCreateTool,
  fetchAdminTools,
  fetchAdminUpdateTool,
} from "@/feature/tool/requests";
import type { ToolSlice, ToolState } from "./types";

/** 工具清单/选中/表单草稿切片:清单装载、选中还原与草稿保存编排。 */
export const createToolSlice: StateCreator<ToolState, [], [], ToolSlice> = (
  set,
  get,
) => {
  /** 清单读域竞态守卫:单调序号,过期响应整体丢弃。 */
  let toolsLoadSeq = 0;
  /** 本地未持久工具 id 前缀(新建保存前仅存在于客户端)。 */
  const TOOL_LOCAL_ID_PREFIX = "tool-local-";
  let toolLocalSeq = 0;

  return {
    tools: [],
    toolsLoadError: false,
    selectedToolId: null,
    toolDraft: null,
    toolFieldErrors: [],
    toolSaveError: false,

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
        toolCredentialApiKey: "",
        toolCredentialFieldErrors: [],
        toolCredentialSaveError: false,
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
  };
};
