/**
 * position 域校验界限单测(归属单测轨):职位创建/编辑请求界限与文案键、
 * 界限常量锁定;落库真值与端点行为归接口轨承接。
 */
import { describe, expect, it } from "vitest";

import {
  POSITION_NAME_MAX,
  POSITION_PROMPT_MAX,
  positionCreateSchema,
  positionUpdateSchema,
} from "@/feature/position/validation";

describe("职位创建契约(positionCreateSchema)", () => {
  it("名称与基础提示词均在界限内的入参通过", () => {
    const result = positionCreateSchema.safeParse({
      name: "前端工程师",
      basePrompt: "你是一名资深前端工程师",
    });
    expect(result.success).toBe(true);
  });

  it.each([
    ["空名称拒绝", "", "admin.error.positionNameRequired"],
    ["纯空白名称拒绝", "   ", "admin.error.positionNameRequired"],
    [
      "超上限名称拒绝",
      "一".repeat(POSITION_NAME_MAX + 1),
      "admin.error.positionNameTooLong",
    ],
  ])("%s", (_desc, name, message) => {
    const result = positionCreateSchema.safeParse({
      name,
      basePrompt: "提示词",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.some((i) => i.message === message)).toBe(true);
  });

  it.each([
    ["上限名称通过", "一".repeat(POSITION_NAME_MAX)],
    ["上限提示词通过", "词".repeat(POSITION_PROMPT_MAX)],
  ])("%s", (_desc, value) => {
    const result = positionCreateSchema.safeParse({
      name: "职位",
      basePrompt: value,
    });
    expect(result.success).toBe(true);
  });

  it.each([
    ["空提示词拒绝", "", "admin.error.positionPromptRequired"],
    [
      "超上限提示词拒绝",
      "词".repeat(POSITION_PROMPT_MAX + 1),
      "admin.error.positionPromptTooLong",
    ],
  ])("%s", (_desc, basePrompt, message) => {
    const result = positionCreateSchema.safeParse({
      name: "职位",
      basePrompt,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.some((i) => i.message === message)).toBe(true);
  });
});

describe("职位编辑契约(positionUpdateSchema)", () => {
  it("空对象通过(全部可选,PATCH 语义)", () => {
    expect(positionUpdateSchema.safeParse({}).success).toBe(true);
  });

  it("仅提交名称的入参通过", () => {
    expect(positionUpdateSchema.safeParse({ name: "后端工程师" }).success).toBe(
      true,
    );
  });

  it("超上限名称拒绝", () => {
    const result = positionUpdateSchema.safeParse({
      name: "一".repeat(POSITION_NAME_MAX + 1),
    });
    expect(result.success).toBe(false);
    expect(
      result.error?.issues.some(
        (i) => i.message === "admin.error.positionNameTooLong",
      ),
    ).toBe(true);
  });
});

describe("界限常量对齐锁定(改动即有意变更,须同步本测试)", () => {
  it("职位名称上限为 20", () => {
    expect(POSITION_NAME_MAX).toBe(20);
  });

  it("职位基础提示词上限为 2000", () => {
    expect(POSITION_PROMPT_MAX).toBe(2000);
  });
});
