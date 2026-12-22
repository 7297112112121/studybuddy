/**
 * 站点背景配置持有层编排测试:fetch 全桩(vi.stubGlobal),断言配置装载、
 * 即改即存乐观写、失败回滚上次成功值与错误置位;面板呈现归组件边界测试。
 * 界面风格 updateSkin 编排在设计期为空壳,相关用例预期红(实现缺失型)。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API_ERROR, type ApiErrorCode, type ApiResult } from "@/config/error";
import { useSiteBackgroundStore } from "@/feature/site-background/presentation/store";

function contractBody(payload: ApiResult<unknown, ApiErrorCode>): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function stubContractFetch(
  byKey: Record<string, ApiResult<unknown, ApiErrorCode>>,
) {
  const fetchMock = vi.fn(
    async (
      url: string | URL | Request,
      init?: RequestInit,
    ): Promise<Response> => {
      const href = typeof url === "string" ? url : url.toString();
      const key = `${init?.method ?? "GET"} ${href}`;
      return contractBody(byKey[key] ?? byKey[href] ?? { ok: true });
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  useSiteBackgroundStore.setState(
    useSiteBackgroundStore.getInitialState(),
    true,
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const ENDPOINT = "/api/admin/background-config";

describe("loadConfig 装载编排", () => {
  it("读端点成功:配置写入且错误清空(含界面风格)", async () => {
    stubContractFetch({
      [`GET ${ENDPOINT}`]: {
        ok: true,
        data: {
          candidate: "aurora",
          animationEnabled: true,
          skin: "minimal-white",
        },
      },
    });

    await useSiteBackgroundStore.getState().loadConfig();

    const state = useSiteBackgroundStore.getState();
    expect(state.config).toEqual({
      candidate: "aurora",
      animationEnabled: true,
      skin: "minimal-white",
    });
    expect(state.error).toBeNull();
    expect(state.loading).toBe(false);
  });

  it("读端点失败:错误码置位且配置保持空", async () => {
    stubContractFetch({
      [`GET ${ENDPOINT}`]: { ok: false, error: API_ERROR.LOAD_FAILED },
    });

    await useSiteBackgroundStore.getState().loadConfig();

    const state = useSiteBackgroundStore.getState();
    expect(state.config).toBeNull();
    expect(state.error).toBe(API_ERROR.LOAD_FAILED);
  });
});

describe("updateCandidate 即改即存编排", () => {
  it("写端点成功:候选乐观落本地", async () => {
    stubContractFetch({
      [`PUT ${ENDPOINT}`]: {
        ok: true,
        data: { candidate: "aurora", animationEnabled: false, skin: "glass" },
      },
    });

    await useSiteBackgroundStore.getState().updateCandidate("aurora");

    const state = useSiteBackgroundStore.getState();
    expect(state.config?.candidate).toBe("aurora");
    expect(state.config?.skin).toBe("glass");
    expect(state.error).toBeNull();
    expect(state.saving).toBe(false);
  });

  it("写端点失败:回滚上次成功值并置错误码", async () => {
    useSiteBackgroundStore.setState({
      config: { candidate: "stars", animationEnabled: false, skin: "glass" },
    });
    stubContractFetch({
      [`PUT ${ENDPOINT}`]: { ok: false, error: API_ERROR.SAVE_FAILED },
    });

    await useSiteBackgroundStore.getState().updateCandidate("aurora");

    const state = useSiteBackgroundStore.getState();
    expect(state.config?.candidate).toBe("stars");
    expect(state.error).toBe(API_ERROR.SAVE_FAILED);
  });

  it("切换背景时保留当前界面风格(整体提交携带原风格)", async () => {
    useSiteBackgroundStore.setState({
      config: {
        candidate: "stars",
        animationEnabled: false,
        skin: "minimal-white",
      },
    });
    const fetchMock = stubContractFetch({
      [`PUT ${ENDPOINT}`]: {
        ok: true,
        data: {
          candidate: "aurora",
          animationEnabled: false,
          skin: "minimal-white",
        },
      },
    });

    await useSiteBackgroundStore.getState().updateCandidate("aurora");

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      candidate: "aurora",
      animationEnabled: false,
      skin: "minimal-white",
    });
  });
});

describe("updateAnimationEnabled 即改即存编排", () => {
  it("写端点成功:开关乐观落本地", async () => {
    stubContractFetch({
      [`PUT ${ENDPOINT}`]: {
        ok: true,
        data: { candidate: "stars", animationEnabled: true, skin: "glass" },
      },
    });

    await useSiteBackgroundStore.getState().updateAnimationEnabled(true);

    const state = useSiteBackgroundStore.getState();
    expect(state.config?.animationEnabled).toBe(true);
    expect(state.error).toBeNull();
  });
});

describe("updateSkin 即改即存编排", () => {
  it("写端点成功:界面风格乐观落本地,背景与动画字段保持不变", async () => {
    useSiteBackgroundStore.setState({
      config: {
        candidate: "white-art",
        animationEnabled: false,
        skin: "glass",
      },
    });
    const fetchMock = stubContractFetch({
      [`PUT ${ENDPOINT}`]: {
        ok: true,
        data: {
          candidate: "white-art",
          animationEnabled: false,
          skin: "minimal-white",
        },
      },
    });

    await useSiteBackgroundStore.getState().updateSkin("minimal-white");

    const state = useSiteBackgroundStore.getState();
    expect(state.config).toEqual({
      candidate: "white-art",
      animationEnabled: false,
      skin: "minimal-white",
    });
    expect(state.error).toBeNull();
    expect(state.saving).toBe(false);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      candidate: "white-art",
      animationEnabled: false,
      skin: "minimal-white",
    });
  });

  it("写端点失败:回滚上次成功值并置错误码", async () => {
    useSiteBackgroundStore.setState({
      config: {
        candidate: "stars",
        animationEnabled: false,
        skin: "glass",
      },
    });
    stubContractFetch({
      [`PUT ${ENDPOINT}`]: { ok: false, error: API_ERROR.SAVE_FAILED },
    });

    await useSiteBackgroundStore.getState().updateSkin("minimal-white");

    const state = useSiteBackgroundStore.getState();
    expect(state.config?.skin).toBe("glass");
    expect(state.error).toBe(API_ERROR.SAVE_FAILED);
  });
});
