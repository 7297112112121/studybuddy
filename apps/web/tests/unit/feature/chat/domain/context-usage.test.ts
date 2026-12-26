/**
 * 会话上下文用量累计口径单测(USER-1,BR-1):首调用含基座全额计入、
 * 次调用按输入增量累计、输出全额累计、输入回落(历史压缩)负增量按 0
 * 只增不减。
 */
import { describe, expect, it } from "vitest";

import { applyModelCallUsage } from "@/feature/chat/domain/context-usage";

describe("会话上下文用量累计(applyModelCallUsage)", () => {
  it("首调用无基准:输入全额计入(系统提示词与工具定义基座随首调用进入)", () => {
    expect(
      applyModelCallUsage(
        { usedTokens: 0, lastChatInputTokens: null },
        { inputTokens: 102_000, outputTokens: 2_000 },
      ),
    ).toEqual({ usedTokens: 104_000, lastChatInputTokens: 102_000 });
  });

  it("次调用按输入增量累计,输出全额累计", () => {
    expect(
      applyModelCallUsage(
        { usedTokens: 104_000, lastChatInputTokens: 102_000 },
        { inputTokens: 106_000, outputTokens: 3_000 },
      ),
    ).toEqual({ usedTokens: 111_000, lastChatInputTokens: 106_000 });
  });

  it("输入回落(历史压缩)负增量按 0,只增不减,基准随最新调用推进", () => {
    expect(
      applyModelCallUsage(
        { usedTokens: 111_000, lastChatInputTokens: 106_000 },
        { inputTokens: 50_000, outputTokens: 1_000 },
      ),
    ).toEqual({ usedTokens: 112_000, lastChatInputTokens: 50_000 });
  });
});
