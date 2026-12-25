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
  syncCommitInputSchema,
} from "@/feature/content/validation";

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
        path: "content.md",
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
            path: "content.md",
            content: "",
            version: 1,
            type: "doc",
          };
    expect(schema.safeParse(input).success).toBe(false);
  });
});
