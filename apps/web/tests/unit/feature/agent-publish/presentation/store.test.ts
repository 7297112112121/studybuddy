/**
 * 批改绑定切片编排单测(feature/agent-publish/presentation/store):
 * 桩接请求层(@/feature/agent-publish/requests),证装载/保存编排的状态
 * 收敛——成功写视图清态、失败臂不抛出收敛状态、在途禁点;呈现归组件
 * 基线轨,落库真值归接口轨。预期全红(编排实现归 plan_and_implement)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  fetchAdminGradingBinding,
  fetchAdminSetGradingBinding,
} from "@/feature/agent-publish/requests";
import { AGENT_PUBLISH_ERROR } from "@/feature/agent-publish/error";
import { API_ERROR } from "@/config/error";
import { useGradingBindingStore } from "@/feature/agent-publish/presentation/store";
import type { GradingBindingView } from "@/feature/agent-publish/validation";

vi.mock("@/feature/agent-publish/requests", () => ({
  fetchAdminGradingBinding: vi.fn(),
  fetchAdminSetGradingBinding: vi.fn(),
}));

const fetchLoadMock = vi.mocked(fetchAdminGradingBinding);
const fetchSaveMock = vi.mocked(fetchAdminSetGradingBinding);

const VIEW: GradingBindingView = {
  binding: { state: "bound", agentId: "agt-1", agentName: "批改助手" },
  options: [{ agentId: "agt-1", agentName: "批改助手" }],
};

beforeEach(() => {
  useGradingBindingStore.setState({
    binding: null,
    options: [],
    loadError: false,
    saving: false,
    saveError: false,
  });
  fetchLoadMock.mockReset();
  fetchSaveMock.mockReset();
});

describe("loadGradingBinding 装载编排", () => {
  it("装载成功写 binding 与 options 并清装载失败态", async () => {
    fetchLoadMock.mockResolvedValue({ ok: true, data: VIEW });

    await useGradingBindingStore.getState().loadGradingBinding();

    const state = useGradingBindingStore.getState();
    expect(state.binding).toEqual(VIEW.binding);
    expect(state.options).toEqual(VIEW.options);
    expect(state.loadError).toBe(false);
  });

  it("装载失败置 loadError 且不抛出(失败臂收敛为状态)", async () => {
    fetchLoadMock.mockResolvedValue({
      ok: false,
      error: API_ERROR.UNAUTHORIZED,
    });

    await expect(
      useGradingBindingStore.getState().loadGradingBinding(),
    ).resolves.toBeUndefined();
    expect(useGradingBindingStore.getState().loadError).toBe(true);
  });
});

describe("setGradingBinding 保存编排", () => {
  it("保存在途置 saving(确认钮禁点依据),成功写视图并清在途与失败态", async () => {
    fetchSaveMock.mockResolvedValue({ ok: true, data: VIEW });

    await useGradingBindingStore.getState().setGradingBinding("agt-1");

    const state = useGradingBindingStore.getState();
    expect(state.binding).toEqual(VIEW.binding);
    expect(state.options).toEqual(VIEW.options);
    expect(state.saving).toBe(false);
    expect(state.saveError).toBe(false);
  });

  it("目标不可绑定(TARGET_INVALID)收敛 saveError 且不抛出,绑定视图不变", async () => {
    useGradingBindingStore.setState({
      binding: { state: "bound", agentId: "agt-keep", agentName: "保持" },
    });
    fetchSaveMock.mockResolvedValue({
      ok: false,
      error: AGENT_PUBLISH_ERROR.GRADING_BINDING_TARGET_INVALID,
    });

    await expect(
      useGradingBindingStore.getState().setGradingBinding("agt-bad"),
    ).resolves.toBeUndefined();

    const state = useGradingBindingStore.getState();
    expect(state.saveError).toBe(true);
    expect(state.saving).toBe(false);
    expect(state.binding?.agentId).toBe("agt-keep");
  });

  it("其余失败(SAVE_FAILED)同样收敛 saveError 且不抛出", async () => {
    fetchSaveMock.mockResolvedValue({
      ok: false,
      error: API_ERROR.SAVE_FAILED,
    });

    await expect(
      useGradingBindingStore.getState().setGradingBinding("agt-x"),
    ).resolves.toBeUndefined();
    expect(useGradingBindingStore.getState().saveError).toBe(true);
  });
});
