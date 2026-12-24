"use client";

/**
 * 课堂代码只读展示件:CodeMirror 只读容器(不承载编辑回传与保存),
 * 复用编辑器装配语言扩展;内容/语言外部变更同步进 view,卸载销毁。
 */
import { StateEffect } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { useEffect, useRef } from "react";

import { buildReadonlyExtensions } from "@/feature/classroom/presentation/editor-extensions";
import type { ClassroomLanguage } from "@/feature/classroom/validation";

interface CodeViewerProps {
  /** 只读展示内容(课堂代码内容,可为空)。 */
  content: string;
  /** 当前语言档位(决定语言扩展装配)。 */
  language: ClassroomLanguage;
}

export function CodeViewer({ content, language }: CodeViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);

  // 挂载一次;content/language 后续变更经下方同步 effect 处理
  // biome-ignore lint/correctness/useExhaustiveDependencies: 挂载一次;content/language 后续变更经下方同步 effect 处理
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const view = new EditorView({
      doc: content,
      extensions: buildReadonlyExtensions(language),
      parent: container,
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== content) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: content },
      });
    }
  }, [content]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: StateEffect.reconfigure.of(buildReadonlyExtensions(language)),
    });
  }, [language]);

  return (
    <div
      ref={containerRef}
      className="min-h-0 flex-1 overflow-auto"
      data-testid="code-viewer"
    />
  );
}
