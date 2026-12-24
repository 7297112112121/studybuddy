/**
 * 模型配置管理页客户端边界测试(store 桩 + 失败策略桩 + 面板桩):装载编排
 * 调 store action、类型注册表取数失败不阻断、面板事件直转 action;面板
 * 呈现归展示面测试,不在此测。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AdminModelConfigsClient from "@/feature/admin/presentation/components/AdminModelConfigsClient";
import type { CredentialTypeItem } from "@/share/ai/agent-client";
import type { ModelConfigDraft } from "@/feature/model-config/domain/model-config-draft";
import adminMessages from "@/share/locales/zh-CN/admin.json";

const adminStore = vi.hoisted(() => ({
  modelConfigs: [] as never[],
  selectedModelConfigId: null as string | null,
  modelConfigDraft: null as ModelConfigDraft | null,
  modelConfigSaveError: false,
  modelConfigDeleting: false,
  modelConfigDeleteError: false,
  modelConfigDeleteBlocked: false,
  modelConfigFieldErrors: [] as string[],
  modelConfigsLoadError: false,
  loadModelConfigs: vi.fn(),
  selectModelConfig: vi.fn(),
  createModelConfig: vi.fn(),
  setModelConfigDraft: vi.fn(),
  saveModelConfigDraft: vi.fn(),
  discardModelConfigDraft: vi.fn(),
  deleteModelConfig: vi.fn(),
}));

const contractAspect = vi.hoisted(() => ({
  useApiFailureHandler: vi.fn(),
}));

const handleApiFailure = vi.fn(
  async (_result: unknown, handlers: { onFailure: () => void }) => {
    handlers.onFailure();
  },
);

const apiAspect = vi.hoisted(() => ({
  fetchAdminCredentialTypes: vi.fn(),
}));

const panelProps = vi.hoisted(() => ({
  calls: [] as Record<string, unknown>[],
}));

vi.mock("@/feature/model-config/presentation/store", () => ({
  useModelConfigStore: () => adminStore,
}));

vi.mock("@/share/api/contract", () => ({
  useApiFailureHandler: contractAspect.useApiFailureHandler,
}));

vi.mock("@/feature/model-config/requests", () => apiAspect);

vi.mock("@/feature/admin/presentation/components/ModelConfigPanel", () => ({
  default: (props: Record<string, unknown>) => {
    panelProps.calls.push(props);
    return null;
  },
}));

afterEach(() => {
  cleanup();
  panelProps.calls.length = 0;
  adminStore.loadModelConfigs.mockReset();
  adminStore.selectModelConfig.mockReset();
  adminStore.createModelConfig.mockReset();
  adminStore.setModelConfigDraft.mockReset();
  adminStore.saveModelConfigDraft.mockReset();
  adminStore.discardModelConfigDraft.mockReset();
  adminStore.deleteModelConfig.mockReset();
  apiAspect.fetchAdminCredentialTypes.mockReset();
  contractAspect.useApiFailureHandler.mockReset();
  handleApiFailure.mockClear();
});

beforeEach(() => {
  contractAspect.useApiFailureHandler.mockReturnValue(handleApiFailure);
});

function renderClient() {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <AdminModelConfigsClient />
    </NextIntlClientProvider>,
  );
}

function mockHappyPath(types: CredentialTypeItem[] = []) {
  adminStore.loadModelConfigs.mockResolvedValue({ ok: true, data: [] });
  apiAspect.fetchAdminCredentialTypes.mockResolvedValue({
    ok: true,
    data: types,
  });
}

describe("AdminModelConfigsClient 装载编排", () => {
  it("挂载即调 store 清单装载与类型注册表取数各一次", async () => {
    mockHappyPath();
    renderClient();

    await waitFor(() => {
      expect(adminStore.loadModelConfigs).toHaveBeenCalledTimes(1);
      expect(apiAspect.fetchAdminCredentialTypes).toHaveBeenCalledTimes(1);
    });
  });

  it("类型注册表成功回执透传面板;失败不阻断,下拉退化为空", async () => {
    const types: CredentialTypeItem[] = [
      { type: "openai", title: "OpenAI API" },
    ];
    mockHappyPath(types);
    renderClient();

    await waitFor(() => {
      expect(panelProps.calls.at(-1)?.credentialTypes).toEqual(types);
    });

    cleanup();
    apiAspect.fetchAdminCredentialTypes.mockReset();
    apiAspect.fetchAdminCredentialTypes.mockResolvedValue({
      ok: false,
      error: "LOAD_FAILED",
    });
    renderClient();
    await waitFor(() => {
      expect(panelProps.calls.at(-1)?.credentialTypes).toEqual([]);
    });
  });

  it("清单装载失败经失败分支策略分派(带 onFailure 兜底)", async () => {
    const failure = { ok: false, error: "UNAUTHORIZED" };
    adminStore.loadModelConfigs.mockResolvedValue(failure);
    apiAspect.fetchAdminCredentialTypes.mockResolvedValue({
      ok: true,
      data: [],
    });
    renderClient();

    await waitFor(() => {
      expect(handleApiFailure).toHaveBeenCalledWith(failure, {
        onFailure: expect.any(Function),
      });
    });
  });
});

describe("AdminModelConfigsClient 面板接线", () => {
  it("store 状态与 action 原样转接面板(fieldErrors 转 Set)", async () => {
    adminStore.modelConfigFieldErrors = ["name", "name", "model"];
    adminStore.modelConfigs = [{ id: "cfg-1" }] as never;
    adminStore.modelConfigDeleteBlocked = true;
    mockHappyPath();
    renderClient();

    const props = await waitFor(() => {
      const last = panelProps.calls.at(-1) as Record<string, unknown>;
      expect(last.configs).toEqual([{ id: "cfg-1" }]);
      return last;
    });

    expect(props.selectedId).toBeNull();
    expect(props.deleteBlocked).toBe(true);
    expect(props.fieldErrors).toBeInstanceOf(Set);
    expect([...(props.fieldErrors as Set<string>)]).toEqual(["name", "model"]);
    expect(props.onSelect).toBe(adminStore.selectModelConfig);
    expect(props.onDraftChange).toBe(adminStore.setModelConfigDraft);
    expect(props.onDiscard).toBe(adminStore.discardModelConfigDraft);
    (props.onSave as () => void)();
    (props.onDelete as () => void)();
    (props.onRetry as () => void)();
    (props.onCreate as () => void)();
    expect(adminStore.saveModelConfigDraft).toHaveBeenCalledTimes(1);
    expect(adminStore.deleteModelConfig).toHaveBeenCalledTimes(1);
    expect(adminStore.loadModelConfigs).toHaveBeenCalledTimes(2);
    expect(adminStore.createModelConfig).toHaveBeenCalledWith("新建模型配置");
  });
});
