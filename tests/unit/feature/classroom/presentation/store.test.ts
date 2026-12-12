/**
 * 课堂草稿 store 单测:恢复(有草稿/空态/失败)、脏标记、静默保存编排
 * (成功归一/失败保脏/超限映射)、语言即时保存、in-flight 合并与离开
 * flush。fetch 经 vi.stubGlobal 桩接;store 为模块单例,每例前重置。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API_ERROR } from "@/config/error";
import type { ClassroomDraftView } from "@/feature/classroom/validation";
import { useClassroomStore } from "@/feature/classroom/presentation/store";

const { hydrate, setContent, setLanguage, saveNow, flushOnLeave } =
  useClassroomStore.getState();

function draftView(
  overrides?: Partial<ClassroomDraftView>,
): ClassroomDraftView {
  return {
    content: "print(1)",
    language: "python",
    updatedAt: "2026-12-13T00:00:00.000Z",
    ...overrides,
  };
}

function okBody(data: unknown) {
  return { json: async () => ({ ok: true, data }) };
}

function okNoData() {
  return { json: async () => ({ ok: true }) };
}

function errorBody(error: string) {
  return { json: async () => ({ ok: false, error }) };
}

function invalidInputBody(field: string) {
  return {
    json: async () => ({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { [field]: "TOO_LONG" },
    }),
  };
}

/** 手工控阀响应:json 属性即未决 promise,测试按序放行构造 in-flight 窗口。 */
function deferredBody() {
  let resolve!: (body: unknown) => void;
  const json = new Promise<unknown>((res) => {
    resolve = res;
  });
  return { json, resolve };
}

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(okNoData());
  vi.stubGlobal("fetch", fetchMock);
  useClassroomStore.setState({
    loaded: false,
    loadError: false,
    emptyDraft: false,
    content: "",
    language: "python",
    dirty: false,
    saving: false,
    lastError: null,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** 取 PUT 请求体的 wire 契约(期望值契约锚定,不由被测物推导)。 */
function putBodies(): Array<{ content: string; language: string }> {
  return fetchMock.mock.calls
    .filter(
      ([url, init]) =>
        String(url).includes("/api/classroom/draft") && init?.method === "PUT",
    )
    .map(([, init]) => JSON.parse(init.body));
}

describe("课堂草稿 store 恢复编排", () => {
  it("hydrate 有草稿:载入内容与语言,dirty=false,loaded=true", async () => {
    fetchMock.mockResolvedValue(
      okBody(draftView({ content: "x=1", language: "java" })),
    );

    await hydrate();
    const state = useClassroomStore.getState();

    expect(state.loaded).toBe(true);
    expect(state.content).toBe("x=1");
    expect(state.language).toBe("java");
    expect(state.dirty).toBe(false);
    expect(state.lastError).toBeNull();
    expect(state.loadError).toBe(false);
    expect(state.emptyDraft).toBe(false);
  });

  it("hydrate 有草稿但 content 为 null:内容落空串(空内容语义 BR-04)", async () => {
    fetchMock.mockResolvedValue(okBody(draftView({ content: null })));

    await hydrate();
    expect(useClassroomStore.getState().content).toBe("");
  });

  it("hydrate 空态(null 载荷):内容为空,语言为默认档 python,emptyDraft 置位(BR-06)", async () => {
    fetchMock.mockResolvedValue(okBody(null));

    await hydrate();
    const state = useClassroomStore.getState();

    expect(state.loaded).toBe(true);
    expect(state.content).toBe("");
    expect(state.language).toBe("python");
    expect(state.dirty).toBe(false);
    expect(state.loadError).toBe(false);
    expect(state.emptyDraft).toBe(true);
  });

  it("hydrate 失败:loaded 仍为 false,loadError 置位,可再次 hydrate 重试", async () => {
    fetchMock.mockResolvedValue(errorBody(API_ERROR.LOAD_FAILED));

    await hydrate();
    expect(useClassroomStore.getState().loaded).toBe(false);
    expect(useClassroomStore.getState().loadError).toBe(true);

    fetchMock.mockResolvedValue(okBody(draftView()));
    await hydrate();
    expect(useClassroomStore.getState().loaded).toBe(true);
    expect(useClassroomStore.getState().loadError).toBe(false);
  });
});

describe("课堂草稿 store 编辑与静默保存编排", () => {
  it("setContent 更新内容并置脏", () => {
    setContent("x=2");

    const state = useClassroomStore.getState();
    expect(state.content).toBe("x=2");
    expect(state.dirty).toBe(true);
  });

  it("saveNow 成功:PUT 携带当前内容与语言,保存后清脏且 saving 回落", async () => {
    fetchMock.mockResolvedValue(okNoData());
    setContent("x=3");

    const ok = await saveNow();
    const state = useClassroomStore.getState();

    expect(ok).toBe(true);
    expect(putBodies()).toEqual([{ content: "x=3", language: "python" }]);
    expect(state.dirty).toBe(false);
    expect(state.saving).toBe(false);
    expect(state.lastError).toBeNull();
  });

  it("saveNow 失败(SAVE_FAILED):内容不丢、脏保留、lastError=save", async () => {
    fetchMock.mockResolvedValue(errorBody(API_ERROR.SAVE_FAILED));
    setContent("keep-me");

    const ok = await saveNow();
    const state = useClassroomStore.getState();

    expect(ok).toBe(false);
    expect(state.content).toBe("keep-me");
    expect(state.dirty).toBe(true);
    expect(state.lastError).toBe("save");
  });

  it("saveNow 超限(INVALID_INPUT content 字段):lastError=limit 且脏保留", async () => {
    fetchMock.mockResolvedValue(invalidInputBody("content"));
    setContent("too-long");

    const ok = await saveNow();
    const state = useClassroomStore.getState();

    expect(ok).toBe(false);
    expect(state.lastError).toBe("limit");
    expect(state.dirty).toBe(true);
  });

  it("setLanguage 即时保存:PUT 携带新语言与当前内容", async () => {
    fetchMock.mockResolvedValue(okNoData());
    setContent("x=4");

    await setLanguage("cpp");

    expect(putBodies()).toEqual([{ content: "x=4", language: "cpp" }]);
    expect(useClassroomStore.getState().language).toBe("cpp");
  });

  it("setLanguage 保存失败:语言档位回退为原档且 lastError=save", async () => {
    fetchMock.mockResolvedValue(errorBody(API_ERROR.SAVE_FAILED));

    await setLanguage("javascript");
    const state = useClassroomStore.getState();

    expect(state.language).toBe("python");
    expect(state.lastError).toBe("save");
    expect(state.dirty).toBe(true);
  });

  it("in-flight 期间重复保存被合并:第二次返回 false 且完成后脏保留(未决 promise 控阀)", async () => {
    const gate = deferredBody();
    fetchMock.mockImplementation(() => ({ json: () => gate.json }));
    setContent("v1");

    const first = saveNow();
    const second = saveNow();
    gate.resolve({ ok: true });
    await Promise.all([first, second]);

    expect(putBodies()).toHaveLength(1);
    expect(useClassroomStore.getState().dirty).toBe(true);
    expect(await second).toBe(false);
  });

  it("in-flight 期间内容继续编辑,保存完成后新内容保留且脏标记不清(快照比对)", async () => {
    const gate = deferredBody();
    fetchMock.mockImplementation(() => ({ json: () => gate.json }));
    setContent("v1");

    const first = saveNow();
    setContent("v2");
    gate.resolve({ ok: true });
    expect(await first).toBe(true);

    const state = useClassroomStore.getState();
    expect(state.content).toBe("v2");
    expect(state.dirty).toBe(true);
  });

  it("INVALID_INPUT 但 fieldErrors 不含 content 字段:归 save 错误标记而非 limit", async () => {
    fetchMock.mockResolvedValue(invalidInputBody("language"));
    setContent("x=5");

    const ok = await saveNow();

    expect(ok).toBe(false);
    expect(useClassroomStore.getState().lastError).toBe("save");
    expect(useClassroomStore.getState().dirty).toBe(true);
  });

  it("空态保存成功:emptyDraft 撤位(记录已存在)", async () => {
    fetchMock.mockResolvedValue(okBody(null));
    await hydrate();
    expect(useClassroomStore.getState().emptyDraft).toBe(true);

    fetchMock.mockResolvedValue(okNoData());
    setContent("first-line");
    const ok = await saveNow();

    expect(ok).toBe(true);
    expect(useClassroomStore.getState().emptyDraft).toBe(false);
  });

  it("flushOnLeave 不脏:不发起 PUT 直接返回 true", async () => {
    const ok = await flushOnLeave();

    expect(ok).toBe(true);
    expect(putBodies()).toHaveLength(0);
  });

  it("flushOnLeave 成功返回 true;失败返回 false 且内容保留", async () => {
    fetchMock.mockResolvedValue(okNoData());
    setContent("leave-ok");
    expect(await flushOnLeave()).toBe(true);

    fetchMock.mockResolvedValue(errorBody(API_ERROR.SAVE_FAILED));
    setContent("leave-fail");
    expect(await flushOnLeave()).toBe(false);
    expect(useClassroomStore.getState().content).toBe("leave-fail");
    expect(useClassroomStore.getState().dirty).toBe(true);
  });
});
