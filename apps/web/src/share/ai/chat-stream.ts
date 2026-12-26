/**
 * AgentEvent→UI message 流转换器(SSE 加工层):python 会话事件流逐帧
 * 解析,只映射打字机文本链路与回复端点事件;心跳注释、坏帧与未知事件
 * 静默跳过,失败收尾写错误块交前端失败态呈现。
 */
import { createUIMessageStream, type UIMessageChunk } from "ai";

import { agentEventSchema, type AgentEvent } from "@/share/ai/agent-events";
import {
  QUIZ_CHANGED_EVENT,
  QUIZ_CHANGED_PART,
  QUIZ_FAILED_EVENT,
  QUIZ_FAILED_PART,
  QUIZ_STARTED_EVENT,
  QUIZ_STARTED_PART,
  quizChangedDataSchema,
  quizFailedDataSchema,
  quizStartedDataSchema,
} from "@/share/ai/bank-events";
import {
  CALENDAR_CHANGED_EVENT,
  CALENDAR_CHANGED_PART,
  calendarChangedDataSchema,
} from "@/share/ai/calendar-events";
import {
  CHAT_CONTEXT_USAGE_PART,
  CONTEXT_USAGE_EVENT,
  chatContextUsageDataSchema,
  contextUsageEventPayloadSchema,
  type ChatContextUsageData,
} from "@/share/ai/chat-context-usage-events";
import {
  CLASSROOM_CHANGED_EVENT,
  CLASSROOM_CHANGED_PART,
  classroomChangedDataSchema,
} from "@/share/ai/classroom-events";
import {
  PLAN_CHANGED_EVENT,
  PLAN_CHANGED_PART,
  planChangedDataSchema,
} from "@/share/ai/plan-events";
import {
  ASK_USER_PART,
  ASK_USER_TOOL_NAME,
  askUserMetadataSchema,
  askUserParamsSchema,
  validateAskUserAnswers,
  type AskUserQuestion,
} from "@/share/ai/ask-user";

const AI_REPLY_FAILED = "AI_REPLY_FAILED";

/** 流转换器可选上下文:续流时注入已知 AskUser 提问定义(TOOL_RESULT_END
 *  只带 metadata,需借 questions 构造完整 data-ask-user 部件);用量回调
 *  (USER-1)承接逐调用用量增量累计落库并回累计值,失败回 null 不阻断流。 */
export type ChatStreamOptions = {
  askUserInvocations?: Array<{
    toolCallId: string;
    replyId: string;
    questions: AskUserQuestion[];
  }>;
  onModelCallUsage?: (usage: {
    callId: string;
    inputTokens: number;
    outputTokens: number;
  }) => Promise<ChatContextUsageData | null>;
};

type AskUserConversionState = {
  invocations: Map<string, { replyId: string; questions: AskUserQuestion[] }>;
};

export function createChatUiMessageStream(
  agentBody: ReadableStream<Uint8Array>,
  options?: ChatStreamOptions,
): ReadableStream<UIMessageChunk> {
  const state: AskUserConversionState = {
    invocations: new Map(
      (options?.askUserInvocations ?? []).map((invocation) => [
        invocation.toolCallId,
        { replyId: invocation.replyId, questions: invocation.questions },
      ]),
    ),
  };
  return createUIMessageStream({
    execute: async ({ writer }) => {
      for await (const payload of sseDataFrames(agentBody)) {
        const event = agentEventSchema.safeParse(payload);
        if (!event.success) continue;
        const chunks = await convertEvent(event.data, state, options);
        for (const chunk of chunks) {
          writer.write(chunk);
        }
        // python 会话流为长连接,run 结束后不断开;回复端点落定(产出
        // finish)即退出消费,上游 reader 随迭代器收尾被取消、连接释放
        if (chunks.some((chunk) => chunk.type === "finish")) {
          return;
        }
      }
    },
    onError: () => AI_REPLY_FAILED,
  });
}

async function convertEvent(
  event: AgentEvent,
  state: AskUserConversionState,
  options?: ChatStreamOptions,
): Promise<UIMessageChunk[]> {
  switch (event.type) {
    case "REQUIRE_EXTERNAL_EXECUTION":
      return convertRequireExternalExecution(event, state);
    case "TOOL_RESULT_END":
      return convertAskUserResult(
        state,
        event.tool_call_id,
        event.state,
        event.metadata,
      );
    case "EXTERNAL_EXECUTION_RESULT":
      return event.execution_results.flatMap((result) =>
        result.name === ASK_USER_TOOL_NAME
          ? convertAskUserResult(
              state,
              result.id,
              result.state,
              result.metadata,
            )
          : [],
      );
    case "REPLY_START":
      return [{ type: "start", messageId: event.reply_id }];
    case "TEXT_BLOCK_START":
      return [{ type: "text-start", id: event.block_id }];
    case "TEXT_BLOCK_DELTA":
      return [{ type: "text-delta", id: event.block_id, delta: event.delta }];
    case "TEXT_BLOCK_END":
      return [{ type: "text-end", id: event.block_id }];
    case "REPLY_END":
      if (event.finished_reason === "error") {
        return [
          { type: "error", errorText: AI_REPLY_FAILED },
          { type: "finish" },
        ];
      }
      return [{ type: "finish" }];
    case "CUSTOM":
      if (event.name === "chat_input_failed") {
        return [
          { type: "error", errorText: AI_REPLY_FAILED },
          { type: "finish" },
        ];
      }
      // 日程变更不入消息历史(仅 onData 现场消费)
      if (event.name === CALENDAR_CHANGED_EVENT) {
        const changed = calendarChangedDataSchema.safeParse(event.value);
        return changed.success
          ? [
              {
                type: CALENDAR_CHANGED_PART,
                data: changed.data,
                transient: true,
              } as UIMessageChunk,
            ]
          : [];
      }
      // 计划域变更同日历域口径(AXY-41):变更 transient 仅 onData 现场消费
      if (event.name === PLAN_CHANGED_EVENT) {
        const changed = planChangedDataSchema.safeParse(event.value);
        return changed.success
          ? [
              {
                type: PLAN_CHANGED_PART,
                data: changed.data,
                transient: true,
              } as UIMessageChunk,
            ]
          : [];
      }
      // 课堂代码域变更同日历/计划域口径(AXY-39)
      if (event.name === CLASSROOM_CHANGED_EVENT) {
        const changed = classroomChangedDataSchema.safeParse(event.value);
        return changed.success
          ? [
              {
                type: CLASSROOM_CHANGED_PART,
                data: changed.data,
                transient: true,
              } as UIMessageChunk,
            ]
          : [];
      }
      // 出题链路事件均 transient(不入消息历史,仅 onData 现场消费):
      // 开始/未完成在对话内呈现,变更触发题库整域重取
      if (event.name === QUIZ_STARTED_EVENT) {
        const started = quizStartedDataSchema.safeParse(event.value);
        return started.success
          ? [
              {
                type: QUIZ_STARTED_PART,
                data: started.data,
                transient: true,
              } as UIMessageChunk,
            ]
          : [];
      }
      if (event.name === QUIZ_CHANGED_EVENT) {
        const changed = quizChangedDataSchema.safeParse(event.value);
        return changed.success
          ? [
              {
                type: QUIZ_CHANGED_PART,
                data: changed.data,
                transient: true,
              } as UIMessageChunk,
            ]
          : [];
      }
      if (event.name === QUIZ_FAILED_EVENT) {
        const failed = quizFailedDataSchema.safeParse(event.value);
        return failed.success
          ? [
              {
                type: QUIZ_FAILED_PART,
                data: failed.data,
                transient: true,
              } as UIMessageChunk,
            ]
          : [];
      }
      // 逐调用用量(USER-1):回调做增量累计落库后回累计值,transient
      // 下发气泡即时更新;载荷非法或回调失败(含落库失败)零产出,气泡
      // 停留旧值,不阻断消息流
      if (event.name === CONTEXT_USAGE_EVENT) {
        const payload = contextUsageEventPayloadSchema.safeParse(event.value);
        if (!payload.success || options?.onModelCallUsage === undefined) {
          return [];
        }
        try {
          const data = await options.onModelCallUsage(payload.data);
          return data === null
            ? []
            : [
                {
                  type: CHAT_CONTEXT_USAGE_PART,
                  data: chatContextUsageDataSchema.parse(data),
                  transient: true,
                } as UIMessageChunk,
              ];
        } catch {
          return [];
        }
      }
      return [];
  }
}

/** 外部执行请求:仅 AskUser 且参数合法时产出 pending 卡片;无论是否
 *  可渲染均以 finish 结束本次消费,避免挂起态前端永久忙碌。 */
function convertRequireExternalExecution(
  event: Extract<AgentEvent, { type: "REQUIRE_EXTERNAL_EXECUTION" }>,
  state: AskUserConversionState,
): UIMessageChunk[] {
  for (const toolCall of event.tool_calls) {
    if (toolCall.name !== ASK_USER_TOOL_NAME) continue;
    let input: unknown;
    try {
      input = JSON.parse(toolCall.input);
    } catch {
      continue;
    }
    const parsed = askUserParamsSchema.safeParse(input);
    if (!parsed.success) continue;
    state.invocations.set(toolCall.id, {
      replyId: event.reply_id,
      questions: parsed.data.questions,
    });
    return [
      {
        type: ASK_USER_PART,
        id: toolCall.id,
        data: {
          toolCallId: toolCall.id,
          replyId: event.reply_id,
          status: "pending",
          questions: parsed.data.questions,
          answers: null,
        },
      } as UIMessageChunk,
      { type: "finish" },
    ];
  }
  return [{ type: "finish" }];
}

/** AskUser 工具结果:success + 合法 metadata 判 answered;interrupted 判
 *  deferred;其余状态不更新卡片。 */
function convertAskUserResult(
  state: AskUserConversionState,
  toolCallId: string,
  resultState: string,
  metadata: unknown,
): UIMessageChunk[] {
  const invocation = state.invocations.get(toolCallId);
  if (invocation === undefined) return [];
  const base = {
    toolCallId,
    replyId: invocation.replyId,
    questions: invocation.questions,
  };
  if (resultState === "success") {
    const parsed = askUserMetadataSchema.safeParse(metadata);
    if (!parsed.success) return [];
    const validated = validateAskUserAnswers(
      invocation.questions,
      parsed.data.answers,
    );
    if (!validated.ok) return [];
    return [
      {
        type: ASK_USER_PART,
        id: toolCallId,
        data: { ...base, status: "answered", answers: validated.answers },
      } as UIMessageChunk,
    ];
  }
  if (resultState === "interrupted") {
    return [
      {
        type: ASK_USER_PART,
        id: toolCallId,
        data: { ...base, status: "deferred", answers: null },
      } as UIMessageChunk,
    ];
  }
  return [];
}

/** SSE 帧解析:`data:` 行取 JSON 载荷,心跳注释行与坏帧静默跳过。 */
async function* sseDataFrames(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<unknown> {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const dataLine = frame
        .split("\n")
        .find((line) => line.startsWith("data:"));
      if (dataLine) {
        const payload = dataLine.slice(5).trim();
        if (payload) {
          try {
            yield JSON.parse(payload);
          } catch {
            // 坏帧跳过
          }
        }
      }
      boundary = buffer.indexOf("\n\n");
    }
  }
}
