/**
 * CodeViewer 只读展示容器测试(CodeMirror 真实实例,jsdom+ResizeObserver
 * 垫片):挂载呈现内容与显式行号、只读不可编辑、外部内容同步、语言切换
 * 保文档、卸载销毁(AC-2/AC-5、BR-03、TR-01)。
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { EditorView } from "@codemirror/view";

import { CodeViewer } from "@/feature/classroom/presentation/components/code-viewer";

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
  const editorNode = container.querySelector(".cm-editor");
  if (!editorNode) {
    throw new Error("CodeMirror 实例未挂载");
  }
  const view = EditorView.findFromDOM(editorNode as HTMLElement);
  if (!view) {
    throw new Error("findFromDOM 未找到 CodeMirror 实例");
  }
  return view;
}

describe("CodeViewer 只读代码展示", () => {
  it("挂载呈现内容与显式行号,且状态只读不可编辑", () => {
    const { container } = render(
      <CodeViewer content={"print(1)\nprint(2)"} language="python" />,
    );
    const view = viewOf(container);

    expect(view.state.doc.toString()).toBe("print(1)\nprint(2)");
    expect(view.state.readOnly).toBe(true);
    expect(view.state.facet(EditorView.editable)).toBe(false);
    expect(container.querySelector(".cm-lineNumbers")).not.toBeNull();
  });

  it("外部内容变更同步进 view", () => {
    const { container, rerender } = render(
      <CodeViewer content="v1" language="python" />,
    );
    const view = viewOf(container);

    rerender(<CodeViewer content="v2-longer" language="python" />);

    expect(view.state.doc.toString()).toBe("v2-longer");
  });

  it("语言变更重装扩展且文档保留", () => {
    const { container, rerender } = render(
      <CodeViewer content="int a;" language="python" />,
    );
    const view = viewOf(container);

    rerender(<CodeViewer content="int a;" language="java" />);

    expect(view.state.doc.toString()).toBe("int a;");
    expect(view.state.readOnly).toBe(true);
  });

  it("卸载销毁 view(无残留 DOM)", () => {
    const { container, unmount } = render(
      <CodeViewer content="" language="python" />,
    );
    expect(container.querySelector(".cm-editor")).not.toBeNull();

    unmount();

    expect(container.querySelector(".cm-editor")).toBeNull();
  });
});
