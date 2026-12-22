import type { StateCreator } from "zustand";

import { invalidToolCredentialKeys } from "@/feature/tool/domain/tool-draft";
import { fetchAdminUpdateTool } from "@/feature/tool/requests";
import type { ToolCredentialSlice, ToolState } from "./types";

/** 联网搜索密钥切片:密钥输入草稿与保存编排。 */
export const createToolCredentialSlice: StateCreator<
  ToolState,
  [],
  [],
  ToolCredentialSlice
> = (set, get) => ({
  toolCredentialApiKey: "",
  toolCredentialFieldErrors: [],
  toolCredentialSaving: false,
  toolCredentialSaveError: false,

  setToolCredentialApiKey: (value) =>
    set({
      toolCredentialApiKey: value,
      toolCredentialFieldErrors: [],
      toolCredentialSaveError: false,
    }),

  saveToolCredential: async () => {
    const { selectedToolId, tools, toolCredentialApiKey } = get();
    if (selectedToolId === null) return null;
    const selectedTool = tools.find((item) => item.id === selectedToolId);
    if (selectedTool === undefined) return null;
    const invalidKeys = invalidToolCredentialKeys(
      toolCredentialApiKey,
      selectedTool.hasCredential,
    );
    if (invalidKeys.length > 0) {
      set({ toolCredentialFieldErrors: invalidKeys });
      return null;
    }
    set({ toolCredentialSaving: true, toolCredentialSaveError: false });
    const result = await fetchAdminUpdateTool(selectedToolId, {
      apiKey: toolCredentialApiKey,
    });
    if (!result.ok) {
      set({ toolCredentialSaving: false, toolCredentialSaveError: true });
      return result;
    }
    set({
      toolCredentialSaving: false,
      toolCredentialSaveError: false,
      toolCredentialFieldErrors: [],
      toolCredentialApiKey: "",
    });
    void get().loadTools();
    return result;
  },
});
