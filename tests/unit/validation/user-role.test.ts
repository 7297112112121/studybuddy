/**
 * 用户角色域校验界限单测(归属单测轨):创建/修改请求界限与文案键、
 * 开关启用与开头提示词的交叉约束、界限常量锁定。校验层为已实现产出,
 * 本文件预期全绿;写路径行为语义归接口轨与 E2E 轨。
 */
import { describe, expect, it } from "vitest";
import type { z } from "zod";

import {
  OPENING_PROMPT_MAX,
  adminAgentGuidanceSchema,
} from "@/validation/admin";
import {
  USER_ROLE_NAME_MAX,
  USER_ROLE_PROMPT_MAX,
  userRoleUpdateSchema,
  userRoleUpsertSchema,
} from "@/validation/user-role";

type ChatIssue = { path: PropertyKey[]; message: string };

/** 取 safeParse 失败 issues 的快捷断言(zod message 即 i18n key)。 */
function issuesOf(schema: z.ZodType, input: unknown) {
  const result = schema.safeParse(input);
  expect(result.success).toBe(false);
  return result.error!.issues;
}

describe("userRoleUpsertSchema", () => {
  it.each([
    [
      "名称空白",
      {
        positionId: "00000000-0000-0000-0000-000000000001",
        name: "  ",
        prompt: "提示词",
      },
      "chat.error.userRoleNameRequired",
    ],
    [
      `名称超 ${USER_ROLE_NAME_MAX} 字`,
      {
        positionId: "00000000-0000-0000-0000-000000000001",
        name: "名".repeat(USER_ROLE_NAME_MAX + 1),
        prompt: "提示词",
      },
      "chat.error.userRoleNameTooLong",
    ],
    [
      "提示词空白",
      {
        positionId: "00000000-0000-0000-0000-000000000001",
        name: "角色",
        prompt: " ",
      },
      "chat.error.userRolePromptRequired",
    ],
    [
      `提示词超 ${USER_ROLE_PROMPT_MAX} 字`,
      {
        positionId: "00000000-0000-0000-0000-000000000001",
        name: "角色",
        prompt: "词".repeat(USER_ROLE_PROMPT_MAX + 1),
      },
      "chat.error.userRolePromptTooLong",
    ],
    [
      "职位标识非 uuid",
      { positionId: "not-uuid", name: "角色", prompt: "提示词" },
      "chat.error.userRolePositionRequired",
    ],
  ])("%s 时拒绝且文案键为 %s", (_reason, input, messageKey) => {
    const issues: ChatIssue[] = issuesOf(userRoleUpsertSchema, input);
    expect(issues.some((issue) => issue.message === messageKey)).toBe(true);
  });

  it("名称与提示词前后空白在界限内被 trim 收口", () => {
    const result = userRoleUpsertSchema.safeParse({
      positionId: "00000000-0000-0000-0000-000000000001",
      name: "  角色甲  ",
      prompt: "  提示词  ",
    });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      positionId: "00000000-0000-0000-0000-000000000001",
      name: "角色甲",
      prompt: "提示词",
    });
  });
});

describe("userRoleUpdateSchema", () => {
  it("至少提交名称或提示词一项,空对象拒绝", () => {
    const issues: ChatIssue[] = issuesOf(userRoleUpdateSchema, {});
    expect(
      issues.some(
        (issue) => issue.message === "chat.error.userRoleNothingToUpdate",
      ),
    ).toBe(true);
  });

  it.each([
    [
      `名称超 ${USER_ROLE_NAME_MAX} 字`,
      { name: "名".repeat(USER_ROLE_NAME_MAX + 1) },
      "chat.error.userRoleNameTooLong",
    ],
    [
      `提示词超 ${USER_ROLE_PROMPT_MAX} 字`,
      { prompt: "词".repeat(USER_ROLE_PROMPT_MAX + 1) },
      "chat.error.userRolePromptTooLong",
    ],
  ])("%s 时拒绝且文案键为 %s", (_reason, input, messageKey) => {
    const issues: ChatIssue[] = issuesOf(userRoleUpdateSchema, input);
    expect(issues.some((issue) => issue.message === messageKey)).toBe(true);
  });

  it("仅提交提示词时通过且名称不出现在产出", () => {
    const result = userRoleUpdateSchema.safeParse({ prompt: "新提示词" });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ prompt: "新提示词" });
  });
});

describe("adminAgentGuidanceSchema", () => {
  it("开关启用而开头提示词缺失时拒绝", () => {
    const issues: ChatIssue[] = issuesOf(adminAgentGuidanceSchema, {
      proactiveOnboarding: true,
    });
    expect(
      issues.some(
        (issue) => issue.message === "admin.error.openingPromptRequired",
      ),
    ).toBe(true);
  });

  it(`开头提示词超 ${OPENING_PROMPT_MAX} 字时拒绝`, () => {
    const issues: ChatIssue[] = issuesOf(adminAgentGuidanceSchema, {
      proactiveOnboarding: true,
      openingPrompt: "词".repeat(OPENING_PROMPT_MAX + 1),
    });
    expect(
      issues.some(
        (issue) => issue.message === "admin.error.openingPromptTooLong",
      ),
    ).toBe(true);
  });

  it("开关关闭时开头提示词可缺省", () => {
    const result = adminAgentGuidanceSchema.safeParse({
      proactiveOnboarding: false,
    });
    expect(result.success).toBe(true);
  });

  it("开关启用且开头提示词在界限内时通过", () => {
    const result = adminAgentGuidanceSchema.safeParse({
      proactiveOnboarding: true,
      openingPrompt: "  开场引导  ",
    });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      proactiveOnboarding: true,
      openingPrompt: "开场引导",
    });
  });
});

describe("界限常量锁定(改动即有意变更,须同步本测试)", () => {
  it("用户级角色名称上限为 50 字", () => {
    expect(USER_ROLE_NAME_MAX).toBe(50);
  });

  it("用户级角色提示词上限为 2000 字", () => {
    expect(USER_ROLE_PROMPT_MAX).toBe(2000);
  });
});
