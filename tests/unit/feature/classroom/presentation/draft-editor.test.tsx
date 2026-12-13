/**
 * DraftEditor 容器测试(CodeMirror 真实实例,jsdom+ResizeObserver 垫片):
 * 挂载装配与初始文档、编辑回传单向上抛、外部内容同步与相等性短路、语言
 * 重配置保文档、卸载销毁。语言扩展装配面见 editor-extensions.test,真实
 * 浏览器交互链路归 e2e。
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { EditorView } from "@codemirror/view";

import { DraftEditor } from "@/feature/classroom/presentation/components/draft-editor";

/** jsdom 无 ResizeObserver,垫空实现(CM6 视口测量用)。 */
beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(cleanup);

/** 从渲染容器取 CM 实例(findFromDOM 官方静态)。 */
function viewOf(container: HTMLElement): EditorView {
  const host = container.querySelector('[data-testid="draft-editor"]');
  const editorNode = host?.querySelector(".cm-editor");
  if (!editorNode) {
    throw new Error("CodeMirror 实例未挂载");
  }
  const view = EditorView.findFromDOM(editorNode as HTMLElement);
  if (!view) {
    throw new Error("findFromDOM 未找到 CodeMirror 实例");
  }
  return view;
}

describe("DraftEditor 容器(CodeMirror 生命周期)", () => {
  it("挂载按初始 value 装配文档", () => {
    const { container } = render(
      <DraftEditor value="print(1)" language="python" onChange={() => {}} />,
    );

    expect(viewOf(container).state.doc.toString()).toBe("print(1)");
  });

  it("编辑事件经 updateListener 单向上抛 onChange", () => {
    const onChange = vi.fn();
    const { container } = render(
      <DraftEditor value="abc" language="python" onChange={onChange} />,
    );
    const view = viewOf(container);

    view.dispatch({ changes: { from: 0, to: 0, insert: "// " } });

    expect(onChange).toHaveBeenCalledWith("// abc");
  });

  it("非文档变更(选择等)不触发 onChange", () => {
    const onChange = vi.fn();
    const { container } = render(
      <DraftEditor value="abc" language="python" onChange={onChange} />,
    );
    const view = viewOf(container);

    view.dispatch({ selection: { anchor: 1 } });

    expect(onChange).not.toHaveBeenCalled();
  });

  it("外部 value 变更同步进 view(恢复/空态落默认)", () => {
    const onChange = vi.fn();
    const { container, rerender } = render(
      <DraftEditor value="v1" language="python" onChange={onChange} />,
    );
    const view = viewOf(container);

    rerender(
      <DraftEditor value="v2-longer" language="python" onChange={onChange} />,
    );

    expect(view.state.doc.toString()).toBe("v2-longer");
  });

  it("自源回环被相等性短路阻断:onChange 后同值 rerender 不再回调", () => {
    const onChange = vi.fn();
    const { container, rerender } = render(
      <DraftEditor value="v1" language="python" onChange={onChange} />,
    );
    const view = viewOf(container);

    view.dispatch({ changes: { from: 0, to: 0, insert: "x" } });
    const callsAfterEdit = onChange.mock.calls.length;
    rerender(<DraftEditor value="xv1" language="python" onChange={onChange} />);

    expect(view.state.doc.toString()).toBe("xv1");
    expect(onChange.mock.calls.length).toBe(callsAfterEdit);
  });

  it("语言变更经 StateEffect.reconfigure 重装扩展且文档保留", () => {
    const { container, rerender } = render(
      <DraftEditor value="int a;" language="python" onChange={() => {}} />,
    );
    const view = viewOf(container);

    rerender(
      <DraftEditor value="int a;" language="java" onChange={() => {}} />,
    );

    expect(view.state.doc.toString()).toBe("int a;");
  });

  it("卸载销毁 view(无残留 DOM)", () => {
    const { container, unmount } = render(
      <DraftEditor value="" language="python" onChange={() => {}} />,
    );
    expect(container.querySelector(".cm-editor")).not.toBeNull();

    unmount();

    expect(container.querySelector(".cm-editor")).toBeNull();
  });
});
