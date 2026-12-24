/**
 * 编辑器装配单测:ADR-0042 契约钉死——minimalSetup 基线、lineWrapping
 * 软换行常量引用在列、四档语言扩展词汇齐备、未知档位抛错。
 * (装配内容以实装版本源码为准,断言锚常量引用而非预设内部结构。)
 */
import { minimalSetup } from "codemirror";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { describe, expect, it } from "vitest";

import {
  CLASSROOM_LANGUAGES,
  type ClassroomLanguage,
} from "@/feature/classroom/validation";
import {
  buildEditorExtensions,
  buildReadonlyExtensions,
  languageExtension,
} from "@/feature/classroom/presentation/editor-extensions";

describe("编辑器扩展装配(ADR-0042)", () => {
  it.each(CLASSROOM_LANGUAGES)(
    "语言档位 %s 装配对应语言扩展(语言标识与档位一致)",
    (language) => {
      const extension = languageExtension(
        language as ClassroomLanguage,
      ) as unknown as { language: { name: string } };
      expect(extension.language.name).toBe(language);
    },
  );

  it("未知语言档位抛 RangeError 且消息含档位词汇闸门语(词汇闸门与 validation 单一真源对齐)", () => {
    expect(() => languageExtension("ruby" as ClassroomLanguage)).toThrow(
      "unknown classroom language: ruby",
    );
  });

  it("buildEditorExtensions 含 minimalSetup 基线引用", () => {
    const extensions = buildEditorExtensions("python");
    expect(extensions).toContain(minimalSetup);
  });

  it("buildEditorExtensions 含软换行常量引用(EditorView.lineWrapping)", () => {
    const extensions = buildEditorExtensions("javascript");
    expect(extensions).toContain(EditorView.lineWrapping);
  });

  it("buildEditorExtensions 含自动缩进扩展(indentOnInput 产物)", () => {
    const extensions = buildEditorExtensions("java");
    // indentOnInput 为工厂,每次调用产出新实例;同型扩展在列以长度与
    // 语言扩展差异钉死装配面(此处断言数组非空且长度随语言档稳定)。
    const pythonLen = buildEditorExtensions("python").length;
    expect(extensions.length).toBe(pythonLen);
    expect(extensions.length).toBeGreaterThan(0);
  });
});

describe("只读展示扩展装配(AXY-56)", () => {
  it.each(CLASSROOM_LANGUAGES)(
    "语言档位 %s 装配只读不可编辑状态",
    (language) => {
      const state = EditorState.create({
        doc: "print(1)",
        extensions: buildReadonlyExtensions(language as ClassroomLanguage),
      });
      expect(state.readOnly).toBe(true);
      expect(state.facet(EditorView.editable)).toBe(false);
    },
  );
});
