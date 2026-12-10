/**
 * agent-publish 域校验契约单测(归属单测轨):发布开关入参、agent 名称
 * 界限对齐锁定、发布状态合并字段可选锚;契约即设计定稿,本文件随骨架
 * 落盘即为绿,红靶在 services 与 endpoint 轨。
 */
import { describe, expect, it } from "vitest";

import { adminAgentPublishSchema } from "@/feature/agent-publish/validation";
import {
  ADMIN_AGENT_NAME_MAX,
  adminAgentViewSchema,
  type AdminAgentChatConfigInput,
} from "@/feature/admin/validation";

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
