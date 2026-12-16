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
  CALENDAR_DELETE_CONFIRM_EVENT,
  CALENDAR_DELETE_CONFIRM_PART,
  calendarChangedDataSchema,
  calendarDeleteConfirmDataSchema,
} from "@/share/ai/calendar-events";
import {
  CLASSROOM_CHANGED_EVENT,
  CLASSROOM_CHANGED_PART,
  CLASSROOM_DELETE_CONFIRM_EVENT,
  CLASSROOM_DELETE_CONFIRM_PART,
  classroomChangedDataSchema,
  classroomDeleteConfirmDataSchema,
} from "@/share/ai/classroom-events";
import {
  PLAN_CHANGED_EVENT,
  PLAN_CHANGED_PART,
  PLAN_DELETE_CONFIRM_EVENT,
  PLAN_DELETE_CONFIRM_PART,
  planChangedDataSchema,
  planDeleteConfirmDataSchema,
} from "@/share/ai/plan-events";

const AI_REPLY_FAILED = "AI_REPLY_FAILED";

export function createChatUiMessageStream(
  agentBody: ReadableStream<Uint8Array>,
): ReadableStream<UIMessageChunk> {
  return createUIMessageStream({
    execute: async ({ writer }) => {
      for await (const payload of sseDataFrames(agentBody)) {
        const event = agentEventSchema.safeParse(payload);
        if (!event.success) continue;
        const chunks = convertEvent(event.data);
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

function convertEvent(event: AgentEvent): UIMessageChunk[] {
  switch (event.type) {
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
      // 日程变更不入消息历史(仅 onData 现场消费);确认卡片留存对话流,
      // 刷新后仍可呈现失效态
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
      if (event.name === CALENDAR_DELETE_CONFIRM_EVENT) {
        const confirm = calendarDeleteConfirmDataSchema.safeParse(event.value);
        return confirm.success
          ? [
              {
                type: CALENDAR_DELETE_CONFIRM_PART,
                id: confirm.data.requestId,
                data: confirm.data,
              } as UIMessageChunk,
            ]
          : [];
      }
      // 计划域变更与确认卡片同日历域口径(AXY-41):变更 transient 仅
      // onData 现场消费;确认卡片留存对话流,刷新后呈失效态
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
      if (event.name === PLAN_DELETE_CONFIRM_EVENT) {
        const confirm = planDeleteConfirmDataSchema.safeParse(event.value);
        return confirm.success
          ? [
              {
                type: PLAN_DELETE_CONFIRM_PART,
                id: confirm.data.requestId,
                data: confirm.data,
              } as UIMessageChunk,
            ]
          : [];
      }
      // 课堂代码域变更与确认卡片同日历/计划域口径(AXY-39):变更
      // transient 仅 onData 现场消费;确认卡片留存对话流,刷新后呈失效态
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
      if (event.name === CLASSROOM_DELETE_CONFIRM_EVENT) {
        const confirm = classroomDeleteConfirmDataSchema.safeParse(event.value);
        return confirm.success
          ? [
              {
                type: CLASSROOM_DELETE_CONFIRM_PART,
                id: confirm.data.requestId,
                data: confirm.data,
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
      return [];
  }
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
