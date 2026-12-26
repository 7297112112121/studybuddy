/**
 * 目录校验放宽单元测试(ITEM-5 S-5/6/7 单元层,AC-3 动态目录):
 * isManagedDir 接受/拒绝表 + 三 schema(entryList/entryCreate/syncCommit)
 * 同源放宽(小改判定:既有导出面,不新增模块)。
 */
import { describe, expect, it } from "vitest";

import {
  entryCreateInputSchema,
  entryListInputSchema,
  isManagedDir,
  renameMoveInputSchema,
  syncCommitInputSchema,
} from "@/feature/content/validation";

describe("renameMoveInputSchema(ITEM-7 D-03 契约)", () => {
  const validDir = "docs/aa";

  it("doc 改文件名+移动目录通过", () => {
    expect(
      renameMoveInputSchema.safeParse({
        dir: validDir,
        fileName: "决策.md",
        version: 1,
      }).success,
    ).toBe(true);
  });

  it("package 整体改名通过", () => {
    expect(
      renameMoveInputSchema.safeParse({
        dir: validDir,
        name: "新包名",
        version: 1,
      }).success,
    ).toBe(true);
  });

  it("无任何目标字段拒绝", () => {
    expect(renameMoveInputSchema.safeParse({ version: 1 }).success).toBe(false);
  });

  it.each([
    ["文件名含分隔符", { fileName: "a/b.md" }],
    ["文件名含反斜杠", { fileName: "a\\b.md" }],
    ["文件名空串", { fileName: "" }],
  ])("非法 fileName 拒绝:%s", (_label, patch) => {
    expect(
      renameMoveInputSchema.safeParse({ ...patch, version: 1 }).success,
    ).toBe(false);
  });

  it("非法目录拒绝", () => {
    expect(
      renameMoveInputSchema.safeParse({ dir: "not-a-dir", version: 1 }).success,
    ).toBe(false);
  });

  it("版本戳缺失拒绝", () => {
    expect(
      renameMoveInputSchema.safeParse({ fileName: "决策.md" }).success,
    ).toBe(false);
  });
});

describe("isManagedDir 接受表(S-5)", () => {
  it.each([
    ["docs/adr"],
    ["docs/aa"],
    [".agents/skills"],
    ["docs/aa/sub"],
    ["docs/aa/sub/deep"],
    [".agents/rules/sub"],
  ])("接受合法目录 %s", (dir) => {
    expect(isManagedDir(dir)).toBe(true);
  });
});

describe("isManagedDir 拒绝表(S-6)", () => {
  it.each([
    [""],
    ["docs"],
    ["/docs/aa"],
    ["docs/aa/"],
    ["docs//aa"],
    ["docs/."],
    ["docs/.."],
    ["docs/../etc"],
    ["src/aa"],
    ["docs/a\\b"],
  ])("拒绝非法目录 %s", (dir) => {
    expect(isManagedDir(dir)).toBe(false);
  });
});

describe("三 schema 同源放宽(S-7 单元层)", () => {
  const validDir = "docs/aa";

  it("entryListInputSchema 接受动态目录", () => {
    expect(entryListInputSchema.safeParse({ dir: validDir }).success).toBe(
      true,
    );
  });

  it("entryCreateInputSchema 接受动态目录", () => {
    expect(
      entryCreateInputSchema.safeParse({
        dir: validDir,
        name: "笔记",
        type: "doc",
      }).success,
    ).toBe(true);
  });

  it("syncCommitInputSchema 接受动态目录", () => {
    expect(
      syncCommitInputSchema.safeParse({
        dir: validDir,
        name: "笔记",
        path: "note.md",
        content: "",
        version: 1,
      }).success,
    ).toBe(true);
  });

  it.each([
    entryListInputSchema,
    entryCreateInputSchema,
    syncCommitInputSchema,
  ])("%# 拒绝非纳管根目录", (schema) => {
    const input =
      schema === entryListInputSchema
        ? { dir: "src/aa" }
        : {
            dir: "src/aa",
            name: "笔记",
            path: "note.md",
            content: "",
            version: 1,
            type: "doc",
          };
    expect(schema.safeParse(input).success).toBe(false);
  });
});
