/**
 * agent-guidance 域校验界限单测(归属单测轨):开关启用与开头提示词的
 * 交叉约束与界限锁定;写路径行为语义归接口轨与 E2E 轨。
 */
import { describe, expect, it } from "vitest";
import type { z } from "zod";

import {
  OPENING_PROMPT_MAX,
  adminAgentGuidanceSchema,
} from "@/feature/agent-guidance/validation";

type ChatIssue = { path: PropertyKey[]; message: string };

/** 取 safeParse 失败 issues 的快捷断言(zod message 即 i18n key)。 */
function issuesOf(schema: z.ZodType, input: unknown) {
  const result = schema.safeParse(input);
  expect(result.success).toBe(false);
  return result.error!.issues;
}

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
