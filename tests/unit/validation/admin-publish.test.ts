/**
 * 职位与发布契约界限单测(归属单测轨):职位创建/编辑界限与文案键、
 * 发布开关入参、发布状态合并字段可选锚;契约即设计定稿,本文件随骨架
 * 落盘即为绿,红靶在 services 与 endpoint 轨。
 * 对齐锁定:界限常量字面值与文案键锁定,改动即有意变更,须同步本测试。
 */
import { describe, expect, it } from "vitest";

import {
  ADMIN_AGENT_NAME_MAX,
  POSITION_NAME_MAX,
  POSITION_PROMPT_MAX,
  adminAgentPublishSchema,
  adminAgentViewSchema,
  positionCreateSchema,
  positionUpdateSchema,
  type AdminAgentChatConfigInput,
} from "@/validation/admin";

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

describe("发布开关入参契约(adminAgentPublishSchema)", () => {
  it.each([true, false])("布尔值 %s 通过", (published) => {
    expect(adminAgentPublishSchema.safeParse({ published }).success).toBe(true);
  });

  it("缺 published 拒绝", () => {
    expect(adminAgentPublishSchema.safeParse({}).success).toBe(false);
  });

  it("非布尔 published 拒绝", () => {
    expect(
      adminAgentPublishSchema.safeParse({ published: "true" }).success,
    ).toBe(false);
  });
});

describe("界限常量对齐锁定(改动即有意变更,须同步本测试)", () => {
  it("职位名称上限为 20", () => {
    expect(POSITION_NAME_MAX).toBe(20);
  });

  it("职位基础提示词上限为 2000", () => {
    expect(POSITION_PROMPT_MAX).toBe(2000);
  });

  it("agent 名称上限收紧为 50", () => {
    expect(ADMIN_AGENT_NAME_MAX).toBe(50);
  });
});

describe("发布状态合并字段(adminAgentViewSchema)", () => {
  // 本组断言目标为 published 字段可选性,chatConfig 取界限内合法值
  const chatConfig: AdminAgentChatConfigInput = {
    contextConfig: {
      triggerRatio: 0.8,
      reserveRatio: 0.1,
      contextBufferRatio: 0.2,
      compressionPrompt: "压缩模板",
      summaryTemplate: "摘要模板",
      summarySchema: {},
      toolResultLimit: 50000,
      compressionFallbackToTruncation: false,
      compressionToolEnabled: false,
      maxImageNum: 0,
    },
    reactConfig: {
      maxIters: 5,
      structuredOutputGraceIters: 1,
      stopOnReject: false,
      interruptionMessage: "中断提示",
      interruptionRaiseCancelledError: false,
    },
    inviteConfig: { invitable: false, inviteDescription: null },
  };

  it("缺 published 通过(python 直出形态,合并前)", () => {
    const result = adminAgentViewSchema.safeParse({
      id: "agt-1",
      name: "示例",
      systemPrompt: "提示词",
      createdAt: "2026-12-09T10:00:00",
      editable: true,
      chatConfig,
    });
    expect(result.success).toBe(true);
  });

  it("含 published 通过(合并后形态)", () => {
    const result = adminAgentViewSchema.safeParse({
      id: "agt-1",
      name: "示例",
      systemPrompt: "提示词",
      createdAt: "2026-12-09T10:00:00",
      editable: true,
      chatConfig,
      published: false,
    });
    expect(result.success).toBe(true);
  });
});
