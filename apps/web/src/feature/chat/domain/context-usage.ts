/**
 * 会话上下文用量的纯累计计算(展示层无关,无 React/无状态):逐调用
 * 增量累计口径(BR-1)——新增输入 = 调用输入 − 上次基准(负值按 0,
 * 只增不减),输出全额累计;无基准(首调用)时输入全额计入(系统提示词
 * 与工具定义基座随首调用进入)。
 */

/** 会话用量累计器(落库行形状的最小计算面)。 */
export type ChatUsageAccumulator = {
  usedTokens: number;
  lastChatInputTokens: number | null;
};

/** 逐调用用量(chat 来源,观测快照同源)。 */
export type ChatModelCallUsage = {
  inputTokens: number;
  outputTokens: number;
};

/** 逐调用增量累计:回写累计器(usedTokens 与基准同步推进)。 */
export function applyModelCallUsage(
  accumulator: ChatUsageAccumulator,
  call: ChatModelCallUsage,
): ChatUsageAccumulator {
  const inputDelta =
    accumulator.lastChatInputTokens === null
      ? call.inputTokens
      : Math.max(0, call.inputTokens - accumulator.lastChatInputTokens);
  return {
    usedTokens: accumulator.usedTokens + inputDelta + call.outputTokens,
    lastChatInputTokens: call.inputTokens,
  };
}
