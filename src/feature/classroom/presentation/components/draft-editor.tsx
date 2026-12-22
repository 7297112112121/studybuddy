"use client";

/**
 * CodeMirror 薄容器(ADR-0042:不引 React 包装器,自写容器持有 EditorView
 * 生命周期):挂载时按所选语言装配扩展,内容/语言外部变更同步进 view,
 * 卸载销毁;仅客户端运行(TR-04)。编辑事件经 onChange 单向上抛,store
 * 是内容唯一写手。
 */
import type { Extension } from "@codemirror/state";
import { StateEffect } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { useEffect, useRef } from "react";

import type { ClassroomLanguage } from "@/feature/classroom/validation";
import { buildEditorExtensions } from "@/feature/classroom/presentation/editor-extensions";

interface DraftEditorProps {
  /** 受控内容源(store 唯一写手,容器仅回传编辑事件)。 */
  value: string;
  /** 当前语言档位(决定语言扩展装配)。 */
  language: ClassroomLanguage;
  /** 编辑回调(容器→store 单向)。 */
  onChange: (content: string) => void;
}

/** 全量扩展装配:ADR-0042 基线+编辑回传监听(语言切换 reconfigure 时一并重建)。 */
function extensionsFor(
  language: ClassroomLanguage,
  onChange: (content: string) => void,
): Extension[] {
  return [
    ...buildEditorExtensions(language),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        onChange(update.state.doc.toString());
      }
    }),
  ];
}

export function DraftEditor({ value, language, onChange }: DraftEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);

  // 渲染期不触 ref(react-compiler 规则):onChange 最新引用经 effect 同步
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // 挂载一次;value/language 后续变更经下方同步 effect 处理,避免重建丢失撤销历史
  // biome-ignore lint/correctness/useExhaustiveDependencies: 挂载一次;value/language 后续变更经下方同步 effect 处理,避免重建丢失撤销历史
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const view = new EditorView({
      doc: value,
      extensions: extensionsFor(language, (next) => onChangeRef.current(next)),
      parent: container,
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  // 外部内容变更(恢复/空态落默认)同步进 view;自源变更回环由相等性短路阻断
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  // 语言变更:根配置重装(StateEffect.reconfigure,实装 RC API)重建扩展面,
  // 保留文档与撤销历史
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: StateEffect.reconfigure.of(
        extensionsFor(language, (next) => onChangeRef.current(next)),
      ),
    });
  }, [language]);

  return (
    <div
      ref={containerRef}
      className="min-h-0 flex-1 overflow-auto"
      data-testid="draft-editor"
    />
  );
}
