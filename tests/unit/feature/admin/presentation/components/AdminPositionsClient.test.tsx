/**
 * 职位管理页客户端边界测试(store 桩 + 失败策略桩 + 面板桩):装载编排
 * 调 store action、清单失败分派、面板事件直转 action;面板呈现归展示面
 * 测试,不在此测。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AdminPositionsClient from "@/feature/admin/presentation/components/AdminPositionsClient";
import type { PositionDraft } from "@/feature/position/domain/position-draft";
import adminMessages from "@/share/locales/zh-CN/admin.json";

const adminStore = vi.hoisted(() => ({
  positions: [] as never[],
  selectedPositionId: null as string | null,
  positionDraft: null as PositionDraft | null,
  positionSaveError: false,
  positionDeleting: false,
  positionDeleteError: false,
  positionFieldErrors: [] as string[],
  positionsLoadError: false,
  loadPositions: vi.fn(),
  selectPosition: vi.fn(),
  createPosition: vi.fn(),
  setPositionDraft: vi.fn(),
  savePositionDraft: vi.fn(),
  discardPositionDraft: vi.fn(),
  deletePosition: vi.fn(),
}));

const contractAspect = vi.hoisted(() => ({
  useApiFailureHandler: vi.fn(),
}));

const handleApiFailure = vi.fn(
  async (_result: unknown, handlers: { onFailure: () => void }) => {
    handlers.onFailure();
  },
);

const panelProps = vi.hoisted(() => ({
  calls: [] as Record<string, unknown>[],
}));

vi.mock("@/feature/position/presentation/store", () => ({
  usePositionStore: () => adminStore,
}));

vi.mock("@/share/api/contract", () => ({
  useApiFailureHandler: contractAspect.useApiFailureHandler,
}));

vi.mock("@/feature/admin/presentation/components/PositionPanel", () => ({
  default: (props: Record<string, unknown>) => {
    panelProps.calls.push(props);
    return null;
  },
}));

afterEach(() => {
  cleanup();
  panelProps.calls.length = 0;
  adminStore.loadPositions.mockReset();
  adminStore.selectPosition.mockReset();
  adminStore.createPosition.mockReset();
  adminStore.setPositionDraft.mockReset();
  adminStore.savePositionDraft.mockReset();
  adminStore.discardPositionDraft.mockReset();
  adminStore.deletePosition.mockReset();
  contractAspect.useApiFailureHandler.mockReset();
  handleApiFailure.mockClear();
});

beforeEach(() => {
  contractAspect.useApiFailureHandler.mockReturnValue(handleApiFailure);
});

function renderClient() {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <AdminPositionsClient />
    </NextIntlClientProvider>,
  );
}

describe("AdminPositionsClient 装载编排", () => {
  it("挂载即调 store 清单装载一次", async () => {
    adminStore.loadPositions.mockResolvedValue({ ok: true, data: [] });
    renderClient();

    await waitFor(() => {
      expect(adminStore.loadPositions).toHaveBeenCalledTimes(1);
    });
  });

  it("清单装载失败经失败分支策略分派(带 onFailure 兜底)", async () => {
    const failure = { ok: false, error: "UNAUTHORIZED" };
    adminStore.loadPositions.mockResolvedValue(failure);
    renderClient();

    await waitFor(() => {
      expect(handleApiFailure).toHaveBeenCalledWith(failure, {
        onFailure: expect.any(Function),
      });
    });
  });
});

describe("AdminPositionsClient 面板接线", () => {
  it("store 状态与 action 原样转接面板(fieldErrors 转 Set,占位名带文案)", async () => {
    adminStore.positionFieldErrors = ["name", "basePrompt"];
    adminStore.positions = [{ id: "pos-1" }] as never;
    adminStore.loadPositions.mockResolvedValue({ ok: true, data: [] });
    renderClient();

    const props = await waitFor(() => {
      const last = panelProps.calls.at(-1) as Record<string, unknown>;
      expect(last.positions).toEqual([{ id: "pos-1" }]);
      return last;
    });

    expect(props.selectedId).toBeNull();
    expect(props.fieldErrors).toBeInstanceOf(Set);
    expect([...(props.fieldErrors as Set<string>)]).toEqual([
      "name",
      "basePrompt",
    ]);
    expect(props.onSelect).toBe(adminStore.selectPosition);
    expect(props.onDraftChange).toBe(adminStore.setPositionDraft);
    expect(props.onDiscard).toBe(adminStore.discardPositionDraft);
    (props.onSave as () => void)();
    (props.onDelete as () => void)();
    (props.onRetry as () => void)();
    (props.onCreate as () => void)();
    expect(adminStore.savePositionDraft).toHaveBeenCalledTimes(1);
    expect(adminStore.deletePosition).toHaveBeenCalledTimes(1);
    expect(adminStore.loadPositions).toHaveBeenCalledTimes(2);
    expect(adminStore.createPosition).toHaveBeenCalledWith("新建职位");
  });
});
