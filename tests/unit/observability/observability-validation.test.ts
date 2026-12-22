/**
 * 观测域校验契约单元测试:快照写入完整性/缺失项不变量、视图契约与
 * 来源枚举边界。
 */
import { describe, expect, it } from "vitest";

import {
  modelCallRecordViewSchema,
  modelCallSnapshotSchema,
  observabilitySessionViewSchema,
  observabilityUsageSummarySchema,
  type ModelCallSnapshot,
} from "@/feature/observability/validation";

function completeSnapshot(): ModelCallSnapshot {
  return {
    callId: "call-1",
    source: "chat",
    sessionKey: "session-1",
    userId: "user-1",
    agentId: "agent-1",
    model: "deepseek-chat",
    inputTokens: 120,
    outputTokens: 80,
    startedAt: "2026-12-22T10:00:00.000Z",
    completedAt: "2026-12-22T10:00:03.000Z",
    status: "complete",
    missingParts: [],
    input: {
      messages: [
        {
          role: "system",
          blocks: [{ type: "text", text: "系统设定" }],
        },
      ],
      toolDefinitions: [],
    },
    output: {
      blocks: [{ type: "text", text: "输出" }],
      finishReason: "completed",
    },
  };
}

describe("modelCallSnapshotSchema", () => {
  it("完整快照通过校验", () => {
    expect(modelCallSnapshotSchema.safeParse(completeSnapshot()).success).toBe(
      true,
    );
  });

  it("全部缺失项与四个空字段一一对应时不完整快照通过校验", () => {
    const snapshot = {
      ...completeSnapshot(),
      status: "incomplete",
      missingParts: ["input", "toolDefinitions", "output", "finishReason"],
      input: { messages: null, toolDefinitions: null },
      output: { blocks: null, finishReason: null },
    };

    expect(modelCallSnapshotSchema.safeParse(snapshot).success).toBe(true);
  });

  it.each([
    ["input", { input: { messages: [], toolDefinitions: [] } }],
    ["toolDefinitions", { input: { messages: [], toolDefinitions: [] } }],
    ["output", { output: { blocks: [], finishReason: "completed" } }],
    ["finishReason", { output: { blocks: [], finishReason: "completed" } }],
  ])("缺失项 %s 标记为缺失但字段存在时拒绝", (part, override) => {
    const snapshot = {
      ...completeSnapshot(),
      status: "incomplete",
      missingParts: [part],
      ...override,
    };

    const parsed = modelCallSnapshotSchema.safeParse(snapshot);
    expect(parsed.success).toBe(false);
  });

  it("missingParts 重复时报错", () => {
    const snapshot = {
      ...completeSnapshot(),
      status: "incomplete",
      missingParts: ["output", "output"],
      output: { blocks: null, finishReason: null },
      input: { messages: [], toolDefinitions: [] },
    };

    const parsed = modelCallSnapshotSchema.safeParse(snapshot);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(
        parsed.error.issues.some(
          (issue) =>
            issue.message === "admin.error.observabilityDuplicateMissingPart",
        ),
      ).toBe(true);
    }
  });

  it("complete 状态携带缺失项时拒绝", () => {
    const snapshot = {
      ...completeSnapshot(),
      missingParts: ["finishReason"],
      output: { blocks: [], finishReason: null },
    };

    const parsed = modelCallSnapshotSchema.safeParse(snapshot);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(
        parsed.error.issues.some(
          (issue) =>
            issue.message === "admin.error.observabilityStatusMismatch",
        ),
      ).toBe(true);
    }
  });

  it("incomplete 状态缺失项为空时拒绝", () => {
    const snapshot = { ...completeSnapshot(), status: "incomplete" };

    const parsed = modelCallSnapshotSchema.safeParse(snapshot);
    expect(parsed.success).toBe(false);
  });

  it("用量非法值归一为 null 且不阻断快照其余字段解析", () => {
    const parsed = modelCallSnapshotSchema.safeParse({
      ...completeSnapshot(),
      inputTokens: -1,
      outputTokens: 3.5,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.inputTokens).toBeNull();
      expect(parsed.data.outputTokens).toBeNull();
      expect(parsed.data.callId).toBe("call-1");
    }
  });

  it("用量缺失时归一为 null", () => {
    const {
      inputTokens: _input,
      outputTokens: _output,
      ...withoutUsage
    } = completeSnapshot();
    void _input;
    void _output;

    const parsed = modelCallSnapshotSchema.safeParse(withoutUsage);

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.inputTokens).toBeNull();
      expect(parsed.data.outputTokens).toBeNull();
    }
  });

  it("来源枚举非法或必填标识缺失时拒绝", () => {
    const invalid = { ...completeSnapshot(), callId: "", source: "embedding" };

    const parsed = modelCallSnapshotSchema.safeParse(invalid);
    expect(parsed.success).toBe(false);
  });
});

describe("观测只读视图契约", () => {
  it("会话视图接受用户名缺失并拒绝非法来源", () => {
    const view = {
      id: "session-1",
      source: "memory",
      userId: "user-1",
      userName: null,
      agentId: null,
      lastCallAt: "2026-12-22T10:00:03.000Z",
    };

    expect(observabilitySessionViewSchema.safeParse(view).success).toBe(true);
    expect(
      observabilitySessionViewSchema.safeParse({ ...view, source: "x" })
        .success,
    ).toBe(false);
  });

  it("调用记录视图接受完整输入输出与缺失项", () => {
    const view = {
      id: "row-1",
      callId: "call-1",
      sequence: 1,
      model: "deepseek-chat",
      status: "incomplete",
      missingParts: ["finishReason"],
      startedAt: "2026-12-22T10:00:00.000Z",
      completedAt: null,
      inputTokens: 120,
      outputTokens: 80,
      input: { messages: [], toolDefinitions: [] },
      output: { blocks: [], finishReason: null },
    };

    expect(modelCallRecordViewSchema.safeParse(view).success).toBe(true);
    expect(
      modelCallRecordViewSchema.safeParse({ ...view, inputTokens: -1 }).success,
    ).toBe(false);
  });

  it("用量汇总视图接受按来源与按模型分组并拒绝负数指标", () => {
    const summary = {
      bySource: [
        {
          source: "chat",
          inputTokens: 120,
          outputTokens: 80,
          totalTokens: 200,
          countedCalls: 1,
          uncountedCalls: 0,
        },
        {
          source: "grading",
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          countedCalls: 0,
          uncountedCalls: 0,
        },
      ],
      byModel: [
        {
          model: "deepseek-chat",
          inputTokens: 120,
          outputTokens: 80,
          totalTokens: 200,
          countedCalls: 1,
          uncountedCalls: 0,
        },
      ],
    };

    expect(observabilityUsageSummarySchema.safeParse(summary).success).toBe(
      true,
    );
    expect(
      observabilityUsageSummarySchema.safeParse({
        ...summary,
        byModel: [{ ...summary.byModel[0], inputTokens: -1 }],
      }).success,
    ).toBe(false);
  });
});
