/**
 * 日程 AI 写链路事件映射测试(src/share/ai/chat-stream.ts 日程 CUSTOM 事件):
 * 零桩直测,事件帧以字节流喂入,断言 UI 块序列——变更事件映射为 transient
 * data part(不入消息历史),确认卡片事件映射为非 transient data part
 * (留存对话流);未知 CUSTOM 名仍静默跳过。
 */
import { describe, expect, it } from "vitest";

import {
  CALENDAR_CHANGED_EVENT,
  CALENDAR_DELETE_CONFIRM_EVENT,
} from "@/share/ai/calendar-events";
import { createChatUiMessageStream } from "@/share/ai/chat-stream";

function agentStream(frames: string[]): ReadableStream<Uint8Array> {
  const encoded = new TextEncoder().encode(frames.join(""));
  return new ReadableStream({
    start(controller) {
      controller.enqueue(encoded);
      controller.close();
    },
  });
}

async function collectChunks(
  stream: ReadableStream<unknown>,
): Promise<unknown[]> {
  const chunks: unknown[] = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return chunks;
}

function customFrame(name: string, value: Record<string, unknown>): string {
  return `data: {"type":"CUSTOM","name":"${name}","value":${JSON.stringify(value)},"id":"e-1","created_at":"2026-12-01T00:00:00Z","metadata":{}}\n\n`;
}

describe("createChatUiMessageStream 日程事件映射", () => {
  it("calendar_changed 写成功 → 映射为 transient data-calendar-changed 块", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          customFrame(CALENDAR_CHANGED_EVENT, {
            action: "created",
            entryId: "entry-1",
          }),
        ]),
      ),
    );

    expect(chunks).toEqual([
      {
        type: "data-calendar-changed",
        data: { action: "created", entryId: "entry-1" },
        transient: true,
      },
    ]);
  });

  it.each(["updated", "deleted"] as const)(
    "calendar_changed 动作 %s → 载荷原样进入 data part",
    async (action) => {
      const chunks = await collectChunks(
        createChatUiMessageStream(
          agentStream([
            customFrame(CALENDAR_CHANGED_EVENT, {
              action,
              entryId: "entry-2",
            }),
          ]),
        ),
      );

      expect(chunks).toEqual([
        {
          type: "data-calendar-changed",
          data: { action, entryId: "entry-2" },
          transient: true,
        },
      ]);
    },
  );

  it("calendar_delete_confirm_requested → 映射为非 transient 确认卡片块", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          customFrame(CALENDAR_DELETE_CONFIRM_EVENT, {
            requestId: "req-1",
            entryId: "entry-3",
            title: "周会",
          }),
        ]),
      ),
    );

    expect(chunks).toEqual([
      {
        type: "data-calendar-delete-confirm",
        id: "req-1",
        data: { requestId: "req-1", entryId: "entry-3", title: "周会" },
      },
    ]);
  });

  it("未知 CUSTOM 名仍静默跳过(既有口径不被日程映射收窄)", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          customFrame("some_other_custom", { anything: 1 }),
          customFrame(CALENDAR_CHANGED_EVENT, {
            action: "created",
            entryId: "entry-1",
          }),
        ]),
      ),
    );

    expect(chunks).toEqual([
      {
        type: "data-calendar-changed",
        data: { action: "created", entryId: "entry-1" },
        transient: true,
      },
    ]);
  });

  it("日程事件不带 finish → 消费不提前终止(后继文本块继续映射)", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          customFrame(CALENDAR_CHANGED_EVENT, {
            action: "updated",
            entryId: "entry-1",
          }),
          'data: {"type":"REPLY_START","reply_id":"r-1","session_id":"s-1","name":"buddy","role":"assistant"}\n\n',
          'data: {"type":"REPLY_END","reply_id":"r-1","session_id":"s-1","finished_reason":"completed"}\n\n',
        ]),
      ),
    );

    expect(chunks).toEqual([
      {
        type: "data-calendar-changed",
        data: { action: "updated", entryId: "entry-1" },
        transient: true,
      },
      { type: "start", messageId: "r-1" },
      { type: "finish" },
    ]);
  });
});
