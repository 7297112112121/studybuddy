/**
 * 课堂代码 store 单测:列表恢复(指针回落/空态/失败)、新建编排(重名域码/
 * 字段错误/可重试分流)、切换编排(flush 失败停留)、按份静默保存(成功
 * 归一/失败保脏/超限映射)、语言即时保存、in-flight 合并与离开 flush。
 * fetch 经 vi.stubGlobal 桩接;store 为模块单例,每例前重置。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API_ERROR } from "@/config/error";
import type {
  ClassroomCodeListItem,
  ClassroomCodeView,
  ClassroomLanguage,
} from "@/feature/classroom/validation";
import { useClassroomStore } from "@/feature/classroom/presentation/store";

const NAME_DUPLICATE_KEY = "classroom.error.nameDuplicate";

function listItem(id: string, name: string): ClassroomCodeListItem {
  return {
    id,
    name,
    language: "python",
    updatedAt: "2026-12-13T00:00:00.000Z",
  };
}

function codeView(id: string, name: string): ClassroomCodeView {
  return {
    id,
    name,
    content: null,
    language: "python",
    updatedAt: "2026-12-13T00:00:00.000Z",
  };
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
function deferredGate() {
  let resolve!: (body: unknown) => void;
  const json = new Promise<unknown>((res) => {
    resolve = res;
  });
  return { json, resolve };
}

type FetchRoutes = {
  list?: unknown;
  create?: unknown;
  run?: unknown;
  codeViews?: Record<string, unknown>;
};

let fetchRoutes: FetchRoutes;

/** 基础桩实现(每例前恢复,防 mockImplementation 泄漏跨例串桩)。 */
async function classroomFetchStub(
  url: unknown,
  init?: RequestInit,
): Promise<{ json: () => Promise<unknown> }> {
  const urlText = String(url);
  if (urlText.includes("/api/classroom/run")) {
    const provided = fetchRoutes.run;
    if (provided === undefined) {
      return {
        json: async () => ({
          ok: true,
          data: {
            runId: "r1",
            status: "completed",
            stdout: "1",
            stderr: null,
            durationMs: 120,
            truncated: false,
            message: null,
          },
        }),
      };
    }
    return "json" in (provided as object)
      ? (provided as { json: () => Promise<unknown> })
      : { json: async () => provided };
  }
  if (init?.method === "POST") {
    const provided = fetchRoutes.create;
    if (provided === undefined) {
      return {
        json: async () => ({ ok: true, data: codeView("c9", "新代码") }),
      };
    }
    // 注入形态兼容:errorBody/invalidInputBody 为响应对象,裸对象为响应体
    return "json" in (provided as object)
      ? (provided as { json: () => Promise<unknown> })
      : { json: async () => provided };
  }
  const body = (() => {
    if (urlText.includes("/api/classroom/codes/last-opened")) {
      return { ok: true };
    }
    if (init?.method === "PUT") {
      return { ok: true };
    }
    if (urlText.endsWith("/api/classroom/codes")) {
      return {
        ok: true,
        data: fetchRoutes.list ?? { items: [], lastOpenedCodeId: null },
      };
    }
    const codeId = urlText.split("/api/classroom/codes/")[1];
    return {
      ok: true,
      data: fetchRoutes.codeViews?.[codeId] ?? codeView(codeId, codeId),
    };
  })();
  return { json: async () => body };
}

const fetchMock = vi.fn(classroomFetchStub);

beforeEach(() => {
  fetchRoutes = {};
  fetchMock.mockImplementation(classroomFetchStub);
  vi.stubGlobal("fetch", fetchMock);
  useClassroomStore.setState(useClassroomStore.getInitialState(), true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** 取按份 PUT 请求体(期望值契约锚定,不由被测物推导)。 */
function putBodies(): Array<{ content: string; language: string }> {
  return fetchMock.mock.calls
    .filter(
      ([url, init]) =>
        String(url).includes("/api/classroom/codes/") &&
        !String(url).includes("last-opened") &&
        init?.method === "PUT",
    )
    .map(([, init]) => JSON.parse((init as RequestInit).body as string));
}

/** 取指针 PUT 请求体。 */
function pointerBodies(): Array<{ codeId: string | null }> {
  return fetchMock.mock.calls
    .filter(
      ([url, init]) =>
        String(url).includes("last-opened") && init?.method === "PUT",
    )
    .map(([, init]) => JSON.parse((init as RequestInit).body as string));
}

describe("课堂代码 store 恢复编排", () => {
  it("hydrate 指针指向名下份:载入列表并打开指针份的内容与语言(SC-01)", async () => {
    fetchRoutes = {
      list: {
        items: [listItem("c1", "排序练习"), listItem("c2", "链表反转")],
        lastOpenedCodeId: "c2",
      },
      codeViews: {
        c2: { ...codeView("c2", "链表反转"), content: "x=2", language: "java" },
      },
    };

    await useClassroomStore.getState().hydrate();
    const state = useClassroomStore.getState();

    expect(state.loaded).toBe(true);
    expect(state.loadError).toBe(false);
    expect(state.codes.map((item) => item.id)).toEqual(["c1", "c2"]);
    expect(state.selectedId).toBe("c2");
    expect(state.content).toBe("x=2");
    expect(state.language).toBe("java");
    expect(state.dirty).toBe(false);
  });

  it("hydrate 无指针:打开列表第一份(SC-06 回落)", async () => {
    fetchRoutes = {
      list: {
        items: [listItem("c1", "第一份"), listItem("c2", "第二份")],
        lastOpenedCodeId: null,
      },
      codeViews: {
        c1: { ...codeView("c1", "第一份"), content: "first", language: "cpp" },
      },
    };

    await useClassroomStore.getState().hydrate();

    expect(useClassroomStore.getState().selectedId).toBe("c1");
    expect(useClassroomStore.getState().content).toBe("first");
  });

  it("hydrate 指针指向不存在份:回落列表第一份(SC-06 失效回落)", async () => {
    fetchRoutes = {
      list: {
        items: [listItem("c1", "第一份")],
        lastOpenedCodeId: "ghost",
      },
    };

    await useClassroomStore.getState().hydrate();

    expect(useClassroomStore.getState().selectedId).toBe("c1");
  });

  it("hydrate 名下无任何代码:空态锚置位,选中为 null,内容为空,语言默认 python(SC-07)", async () => {
    await useClassroomStore.getState().hydrate();
    const state = useClassroomStore.getState();

    expect(state.loaded).toBe(true);
    expect(state.codes).toEqual([]);
    expect(state.selectedId).toBeNull();
    expect(state.content).toBe("");
    expect(state.language).toBe("python");
    expect(state.dirty).toBe(false);
  });

  it("hydrate 列表读取失败:loaded 仍为 false,loadError 置位可重试(SC-12)", async () => {
    fetchRoutes = {};
    fetchMock.mockImplementationOnce(async () =>
      errorBody(API_ERROR.LOAD_FAILED),
    );

    await useClassroomStore.getState().hydrate();
    expect(useClassroomStore.getState().loaded).toBe(false);
    expect(useClassroomStore.getState().loadError).toBe(true);

    await useClassroomStore.getState().hydrate();
    expect(useClassroomStore.getState().loadError).toBe(false);
    expect(useClassroomStore.getState().loaded).toBe(true);
  });
});

describe("课堂代码 store 新建编排", () => {
  it("createCode 成功:列表追加、自动打开新份(空内容、默认语言)、指针指向新份(SC-02)", async () => {
    fetchRoutes = {
      list: { items: [listItem("c1", "已有份")], lastOpenedCodeId: null },
    };
    await useClassroomStore.getState().hydrate();

    fetchRoutes.create = { ok: true, data: codeView("c9", "新代码") };
    const outcome = await useClassroomStore.getState().createCode("新代码");
    const state = useClassroomStore.getState();

    expect(outcome).toEqual({ ok: true });
    expect(state.codes.map((item) => item.id)).toEqual(["c1", "c9"]);
    expect(state.selectedId).toBe("c9");
    expect(state.content).toBe("");
    expect(state.language).toBe("python");
    expect(pointerBodies()).toEqual([{ codeId: "c9" }]);
  });

  it("createCode 重名(唯一冲突域码):outcome 携带名称字段错误,列表不变(SC-04)", async () => {
    fetchRoutes.create = errorBody("CLASSROOM_CODE_NAME_DUPLICATE");

    const outcome = await useClassroomStore.getState().createCode("重名");

    expect(outcome).toEqual({
      ok: false,
      fieldErrors: { name: NAME_DUPLICATE_KEY },
    });
    expect(useClassroomStore.getState().codes).toEqual([]);
  });

  it("createCode 字段校验失败(INVALID_INPUT):outcome 透传字段错误不发请求语义(SC-03)", async () => {
    fetchRoutes.create = invalidInputBody("name");

    const outcome = await useClassroomStore.getState().createCode("");

    expect(outcome).toEqual({
      ok: false,
      fieldErrors: { name: "TOO_LONG" },
    });
  });

  it("createCode 技术失败(SAVE_FAILED):outcome 标记可重试(SC-13)", async () => {
    fetchRoutes.create = errorBody(API_ERROR.SAVE_FAILED);

    const outcome = await useClassroomStore.getState().createCode("某份");

    expect(outcome).toEqual({ ok: false, retryable: true });
  });
});

describe("课堂代码 store 切换编排", () => {
  it("selectCode 成功:打开目标份内容与语言,指针指向目标份(SC-01)", async () => {
    fetchRoutes = {
      list: {
        items: [listItem("c1", "甲"), listItem("c2", "乙")],
        lastOpenedCodeId: "c1",
      },
      codeViews: {
        c1: { ...codeView("c1", "甲"), content: "a=1", language: "python" },
        c2: { ...codeView("c2", "乙"), content: "b=2", language: "cpp" },
      },
    };
    await useClassroomStore.getState().hydrate();

    const ok = await useClassroomStore.getState().selectCode("c2");
    const state = useClassroomStore.getState();

    expect(ok).toBe(true);
    expect(state.selectedId).toBe("c2");
    expect(state.content).toBe("b=2");
    expect(state.language).toBe("cpp");
    expect(state.dirty).toBe(false);
    expect(pointerBodies()).toEqual([{ codeId: "c2" }]);
  });

  it("selectCode 切换前 flush 失败:停留原份,lastError=save,目标份未打开(SC-08)", async () => {
    fetchRoutes = {
      list: {
        items: [listItem("c1", "甲"), listItem("c2", "乙")],
        lastOpenedCodeId: "c1",
      },
      codeViews: { c1: codeView("c1", "甲") },
    };
    await useClassroomStore.getState().hydrate();
    useClassroomStore.getState().setContent("未保存内容");

    fetchMock.mockImplementationOnce(async () =>
      errorBody(API_ERROR.SAVE_FAILED),
    );
    const ok = await useClassroomStore.getState().selectCode("c2");
    const state = useClassroomStore.getState();

    expect(ok).toBe(false);
    expect(state.selectedId).toBe("c1");
    expect(state.content).toBe("未保存内容");
    expect(state.lastError).toBe("save");
    expect(pointerBodies()).toEqual([]);
  });
});

describe("课堂代码 store 编辑与静默保存编排", () => {
  it("setContent 更新内容并置脏", () => {
    useClassroomStore.getState().setContent("x=2");

    const state = useClassroomStore.getState();
    expect(state.content).toBe("x=2");
    expect(state.dirty).toBe(true);
  });

  it("saveNow 成功:PUT 携带当前内容与语言到选中份,保存后清脏且 saving 回落(SC-09)", async () => {
    useClassroomStore.setState({
      selectedId: "c1",
      codes: [listItem("c1", "甲")],
    });
    useClassroomStore.getState().setContent("x=3");

    const ok = await useClassroomStore.getState().saveNow();
    const state = useClassroomStore.getState();

    expect(ok).toBe(true);
    expect(putBodies()).toEqual([{ content: "x=3", language: "python" }]);
    expect(state.dirty).toBe(false);
    expect(state.saving).toBe(false);
    expect(state.lastError).toBeNull();
  });

  it("saveNow 失败(SAVE_FAILED):内容不丢、脏保留、lastError=save(SC-09)", async () => {
    useClassroomStore.setState({
      selectedId: "c1",
      codes: [listItem("c1", "甲")],
    });
    fetchRoutes = {};
    fetchMock.mockImplementationOnce(async () =>
      errorBody(API_ERROR.SAVE_FAILED),
    );
    useClassroomStore.getState().setContent("keep-me");

    const ok = await useClassroomStore.getState().saveNow();
    const state = useClassroomStore.getState();

    expect(ok).toBe(false);
    expect(state.content).toBe("keep-me");
    expect(state.dirty).toBe(true);
    expect(state.lastError).toBe("save");
  });

  it("saveNow 超限(INVALID_INPUT content 字段):lastError=limit 且脏保留(SC-10)", async () => {
    useClassroomStore.setState({
      selectedId: "c1",
      codes: [listItem("c1", "甲")],
    });
    fetchMock.mockImplementationOnce(async () => invalidInputBody("content"));
    useClassroomStore.getState().setContent("too-long");

    const ok = await useClassroomStore.getState().saveNow();

    expect(ok).toBe(false);
    expect(useClassroomStore.getState().lastError).toBe("limit");
    expect(useClassroomStore.getState().dirty).toBe(true);
  });

  it("setLanguage 即时保存:PUT 携带新语言与当前内容(SC-01)", async () => {
    useClassroomStore.setState({
      selectedId: "c1",
      codes: [listItem("c1", "甲")],
    });
    useClassroomStore.getState().setContent("x=4");

    await useClassroomStore.getState().setLanguage("cpp");

    expect(putBodies()).toEqual([{ content: "x=4", language: "cpp" }]);
    expect(useClassroomStore.getState().language).toBe("cpp");
  });

  it("setLanguage 保存失败:语言档位回退为原档且 lastError=save(SC-11)", async () => {
    useClassroomStore.setState({
      selectedId: "c1",
      codes: [listItem("c1", "甲")],
    });
    fetchMock.mockImplementationOnce(async () =>
      errorBody(API_ERROR.SAVE_FAILED),
    );

    await useClassroomStore.getState().setLanguage("javascript");
    const state = useClassroomStore.getState();

    expect(state.language).toBe("python");
    expect(state.lastError).toBe("save");
    expect(state.dirty).toBe(true);
  });

  it("in-flight 期间重复保存被合并:第二次返回 false 且完成后脏保留(未决 promise 控阀)", async () => {
    useClassroomStore.setState({
      selectedId: "c1",
      codes: [listItem("c1", "甲")],
    });
    const gate = deferredGate();
    fetchMock.mockImplementation(async () => ({ json: () => gate.json }));
    useClassroomStore.getState().setContent("v1");

    const first = useClassroomStore.getState().saveNow();
    const second = useClassroomStore.getState().saveNow();
    gate.resolve({ ok: true });
    await Promise.all([first, second]);

    expect(putBodies()).toHaveLength(1);
    expect(useClassroomStore.getState().dirty).toBe(true);
    expect(await second).toBe(false);
  });

  it("flushOnLeave 不脏:不发起 PUT 直接返回 true", async () => {
    const ok = await useClassroomStore.getState().flushOnLeave();

    expect(ok).toBe(true);
    expect(putBodies()).toHaveLength(0);
  });

  it("flushOnLeave 成功返回 true;失败返回 false 且内容保留(SC-08/AC-5)", async () => {
    useClassroomStore.setState({
      selectedId: "c1",
      codes: [listItem("c1", "甲")],
    });
    useClassroomStore.getState().setContent("leave-ok");
    expect(await useClassroomStore.getState().flushOnLeave()).toBe(true);

    fetchMock.mockImplementationOnce(async () =>
      errorBody(API_ERROR.SAVE_FAILED),
    );
    useClassroomStore.getState().setContent("leave-fail");
    expect(await useClassroomStore.getState().flushOnLeave()).toBe(false);
    expect(useClassroomStore.getState().content).toBe("leave-fail");
    expect(useClassroomStore.getState().dirty).toBe(true);
  });
});

/** 取运行 POST 请求体(快照固化期望锚)。 */
function runBodies(): Array<{
  codeId: string;
  language: string;
  content: string;
}> {
  return fetchMock.mock.calls
    .filter(([url]) => String(url).includes("/api/classroom/run"))
    .map(([, init]) => JSON.parse((init as RequestInit).body as string));
}

function runView(status: string) {
  return {
    runId: "r1",
    status,
    stdout: status === "completed" ? "1" : null,
    stderr: null,
    durationMs: 120,
    truncated: false,
    message: null,
  };
}

describe("课堂代码 store 运行编排", () => {
  beforeEach(() => {
    useClassroomStore.setState({
      loaded: true,
      codes: [listItem("c1", "排序练习")],
      selectedId: "c1",
      content: "print(1)",
      language: "python",
    });
  });

  it("运行发起:按发起时刻内容快照固化请求,运行中态在场,终态写回结果且不中断编辑", async () => {
    const gate = deferredGate();
    fetchRoutes.run = { json: () => gate.json };
    const pending = useClassroomStore.getState().runCode();

    expect(useClassroomStore.getState().runStatus).toBe("running");

    useClassroomStore.getState().setContent("print(2)");
    gate.resolve({ ok: true, data: runView("completed") });
    await pending;

    expect(runBodies()).toEqual([
      { codeId: "c1", language: "python", content: "print(1)" },
    ]);
    expect(useClassroomStore.getState().runStatus).toBe("idle");
    expect(useClassroomStore.getState().runResult?.status).toBe("completed");
    expect(useClassroomStore.getState().runResult?.stdout).toBe("1");
    expect(useClassroomStore.getState().content).toBe("print(2)");
  });

  it("运行中重复发起:不发第二个运行请求(同份单飞)", async () => {
    const gate = deferredGate();
    fetchRoutes.run = { json: () => gate.json };
    const first = useClassroomStore.getState().runCode();
    await useClassroomStore.getState().runCode();
    gate.resolve({ ok: true, data: runView("completed") });
    await first;

    expect(runBodies()).toHaveLength(1);
  });

  it("业务失败臂:失败视图写回结果供失败原因呈现,轻标记不置位", async () => {
    fetchRoutes.run = { ok: true, data: runView("failed") };
    await useClassroomStore.getState().runCode();

    expect(useClassroomStore.getState().runResult?.status).toBe("failed");
    expect(useClassroomStore.getState().runError).toBe(false);
  });

  it("技术失败(兜底码):轻标记置位,运行态回落空闲,结果不写", async () => {
    fetchMock.mockImplementationOnce(async () =>
      errorBody(API_ERROR.SAVE_FAILED),
    );
    await useClassroomStore.getState().runCode();

    expect(useClassroomStore.getState().runStatus).toBe("idle");
    expect(useClassroomStore.getState().runError).toBe(true);
    expect(useClassroomStore.getState().runResult).toBeNull();
  });

  it("语言不在可运行集合:不发请求,置说明提示,运行态保持空闲", async () => {
    useClassroomStore.setState({ language: "ruby" as ClassroomLanguage });
    await useClassroomStore.getState().runCode();

    expect(runBodies()).toHaveLength(0);
    expect(useClassroomStore.getState().runNotice).toBe("unsupported");
    expect(useClassroomStore.getState().runStatus).toBe("idle");
  });

  it("再次发起成功:清除旧轻标记与说明提示", async () => {
    useClassroomStore.setState({ runError: true, runNotice: "unsupported" });
    await useClassroomStore.getState().runCode();

    expect(useClassroomStore.getState().runError).toBe(false);
    expect(useClassroomStore.getState().runNotice).toBeNull();
  });
});
