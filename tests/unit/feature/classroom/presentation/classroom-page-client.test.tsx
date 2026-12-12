/**
 * 我的课堂客户端组合层测试(装配面):读取态/失败重试/空态引导条件呈现、
 * 编辑接线(setContent+防抖排程 1500ms)、应用内离开 flush 拦截(成功跳转/
 * 失败停留/站外与非左键不干预)。mock 边界:store(selector 形状+getState)、
 * next/navigation、三个子组件(装配面断言 props 接线);文案走真实 i18n。
 * 排程经 setTimeout spy 观察(注入档位 1500ms),不依赖真实时延。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import ClassroomPageClient from "@/feature/classroom/presentation/components/classroom-page-client";
import classroomMessages from "@/share/locales/zh-CN/classroom.json";

const storeState = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
}));

vi.mock("@/feature/classroom/presentation/store", () => ({
  useClassroomStore: Object.assign(
    (selector: (s: Record<string, unknown>) => unknown) =>
      selector(storeState.state),
    { getState: () => storeState.state },
  ),
}));

const router = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

const children = vi.hoisted(() => ({
  toolbar: vi.fn(),
  editor: vi.fn(),
  hint: vi.fn(),
}));

vi.mock("@/feature/classroom/presentation/components/draft-toolbar", () => ({
  DraftToolbar: (props: unknown) => (children.toolbar(props), null),
}));

vi.mock("@/feature/classroom/presentation/components/draft-editor", () => ({
  DraftEditor: (props: unknown) => (children.editor(props), null),
}));

vi.mock(
  "@/feature/classroom/presentation/components/draft-empty-hint",
  () => ({
    DraftEmptyHint: () => (children.hint(), null),
  }),
);

interface BaseState {
  content: string;
  language: string;
  saving: boolean;
  lastError: string | null;
  loaded: boolean;
  loadError: boolean;
  emptyDraft: boolean;
  dirty: boolean;
  hydrate: ReturnType<typeof vi.fn>;
  setContent: ReturnType<typeof vi.fn>;
  setLanguage: ReturnType<typeof vi.fn>;
  flushOnLeave: ReturnType<typeof vi.fn>;
  saveNow: ReturnType<typeof vi.fn>;
}

function baseState(
  overrides?: Partial<BaseState>,
): Record<string, unknown> {
  return {
    content: "",
    language: "python",
    saving: false,
    lastError: null,
    loaded: false,
    loadError: false,
    emptyDraft: false,
    dirty: true,
    hydrate: vi.fn().mockResolvedValue(undefined),
    setContent: vi.fn(),
    setLanguage: vi.fn().mockResolvedValue(undefined),
    flushOnLeave: vi.fn().mockResolvedValue(true),
    saveNow: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

function renderClient() {
  return render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ classroom: classroomMessages }}
    >
      <ClassroomPageClient />
    </NextIntlClientProvider>,
  );
}

/** 站内链接点击(capture 拦截目标)。 */
function clickAnchor(href: string, button = 0): MouseEvent {
  const anchor = document.createElement("a");
  anchor.setAttribute("href", href);
  document.body.appendChild(anchor);
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, button });
  anchor.dispatchEvent(event);
  anchor.remove();
  return event;
}

beforeEach(() => {
  children.toolbar.mockClear();
  children.editor.mockClear();
  children.hint.mockClear();
  router.push.mockClear();
  storeState.state = baseState();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("读取态与失败重试呈现", () => {
  it("未装载呈现读取中文案,不装配编辑面", () => {
    storeState.state = baseState({ loaded: false, loadError: false });

    renderClient();

    expect(document.body.textContent).toContain("草稿读取中…");
    expect(children.toolbar).not.toHaveBeenCalled();
    expect(children.editor).not.toHaveBeenCalled();
    expect(storeState.state.hydrate).toHaveBeenCalledTimes(1);
  });

  it("装载失败呈现错误标记与重试入口,重试点击再次 hydrate", () => {
    storeState.state = baseState({ loaded: false, loadError: true });

    const { getByText } = renderClient();

    const alert = getByText("草稿读取失败");
    expect(alert.getAttribute("role")).toBe("alert");
    expect(getByText("重试")).toBeDefined();
    expect(storeState.state.hydrate).toHaveBeenCalledTimes(1);

    getByText("重试").dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    );
    expect(storeState.state.hydrate).toHaveBeenCalledTimes(2);
  });

  it("装载完成装配工具条与编辑器,语言/保存态经 props 注入", () => {
    storeState.state = baseState({
      loaded: true,
      language: "java",
      saving: true,
      lastError: "save",
    });

    renderClient();

    expect(children.toolbar).toHaveBeenCalledTimes(1);
    const toolbarProps = children.toolbar.mock.calls[0][0] as Record<string, unknown>;
    expect(toolbarProps.language).toBe("java");
    expect(toolbarProps.saving).toBe(true);
    expect(toolbarProps.lastError).toBe("save");
    expect(children.editor).toHaveBeenCalledTimes(1);
  });

  it("空态呈现引导,非空草稿不呈现", () => {
    storeState.state = baseState({ loaded: true, emptyDraft: true });

    renderClient();
    expect(children.hint).toHaveBeenCalledTimes(1);
    cleanup();

    children.hint.mockClear();
    storeState.state = baseState({ loaded: true, emptyDraft: false });
    renderClient();
    expect(children.hint).not.toHaveBeenCalled();
  });
});

describe("编辑接线与防抖排程", () => {
  it("编辑回传触发 setContent 并排程 1500ms 防抖保存", () => {
    storeState.state = baseState({ loaded: true, dirty: true });
    renderClient();

    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
    const editorProps = children.editor.mock.calls[0][0] as {
      onChange: (content: string) => void;
    };
    editorProps.onChange("x=1");

    expect(
      (storeState.state.setContent as ReturnType<typeof vi.fn>).mock.calls,
    ).toEqual([["x=1"]]);
    const scheduled = setTimeoutSpy.mock.calls.find(
      ([, ms]) => ms === 1500,
    );
    expect(scheduled).toBeDefined();

    scheduled![0]();
    expect(
      (storeState.state.saveNow as ReturnType<typeof vi.fn>),
    ).toHaveBeenCalledTimes(1);
  });

  it("不脏时防抖到点不发起保存(直通成功)", () => {
    storeState.state = baseState({ loaded: true, dirty: false });
    renderClient();

    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
    const editorProps = children.editor.mock.calls[0][0] as {
      onChange: (content: string) => void;
    };
    editorProps.onChange("x=2");
    const scheduled = setTimeoutSpy.mock.calls.find(([, ms]) => ms === 1500);

    scheduled![0]();

    expect(
      storeState.state.saveNow as ReturnType<typeof vi.fn>,
    ).not.toHaveBeenCalled();
  });
});

describe("应用内离开 flush 拦截", () => {
  it("站内链接点击拦截:flush 成功才跳转目标页", async () => {
    storeState.state = baseState({ loaded: true });
    renderClient();

    const event = clickAnchor("/calendar");
    await Promise.resolve();

    expect(
      storeState.state.flushOnLeave as ReturnType<typeof vi.fn>,
    ).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith("/calendar");
    expect(event.defaultPrevented).toBe(true);
  });

  it("flush 失败停留原页(不跳转)", async () => {
    storeState.state = baseState({
      loaded: true,
      flushOnLeave: vi.fn().mockResolvedValue(false),
    });
    renderClient();

    clickAnchor("/workbench");
    await Promise.resolve();

    expect(router.push).not.toHaveBeenCalled();
  });

  it("站外链接不拦截", async () => {
    storeState.state = baseState({ loaded: true });
    renderClient();

    clickAnchor("https://example.com/outside");
    await Promise.resolve();

    expect(
      storeState.state.flushOnLeave as ReturnType<typeof vi.fn>,
    ).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("非左键点击不拦截", async () => {
    storeState.state = baseState({ loaded: true });
    renderClient();

    clickAnchor("/calendar", 2);
    await Promise.resolve();

    expect(
      storeState.state.flushOnLeave as ReturnType<typeof vi.fn>,
    ).not.toHaveBeenCalled();
  });
});
