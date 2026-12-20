/**
 * 编辑器装配(ADR-0042:minimalSetup 基线+显式扩展,不引 React 包装器)。
 * 语言扩展词汇与 validation.ts 的 CLASSROOM_LANGUAGES 单一真源对齐;
 * 装配内容以实装版本源码为准(ADR-0042 风险登记)。
 */
import { cpp } from "@codemirror/lang-cpp";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { minimalSetup } from "codemirror";
import { indentOnInput } from "@codemirror/language";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView, lineNumbers } from "@codemirror/view";

import type { ClassroomLanguage } from "@/feature/classroom/validation";

/** 语言档位 → 语言包扩展映射(未知档位抛 RangeError,词汇闸门)。 */
export function languageExtension(language: ClassroomLanguage): Extension {
  switch (language) {
    case "python":
      return python();
    case "javascript":
      return javascript();
    case "java":
      return java();
    case "cpp":
      return cpp();
    default: {
      throw new RangeError(`unknown classroom language: ${String(language)}`);
    }
  }
}

/** 编辑器扩展装配:minimalSetup 基线+自动缩进+软换行+所选语言扩展。 */
export function buildEditorExtensions(
  language: ClassroomLanguage,
): Extension[] {
  return [
    minimalSetup,
    indentOnInput(),
    EditorView.lineWrapping,
    languageExtension(language),
  ];
}

/** 只读代码展示扩展装配:显式行号+只读不可编辑+软换行+所选语言扩展。 */
export function buildReadonlyExtensions(
  language: ClassroomLanguage,
): Extension[] {
  return [
    minimalSetup,
    lineNumbers(),
    EditorView.lineWrapping,
    EditorView.editable.of(false),
    EditorState.readOnly.of(true),
    languageExtension(language),
  ];
}
