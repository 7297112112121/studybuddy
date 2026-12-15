/**
 * 课堂代码 AI 写链路事件映射测试(src/share/ai/chat-stream.ts 课堂 CUSTOM
 * 事件,AXY-39):零桩直测,事件帧以字节流喂入,断言 UI 块序列——变更事件
 * 映射为 transient data part(不入消息历史),确认卡片事件映射为非
 * transient data part(留存对话流);未知 CUSTOM 名仍静默跳过。形态对齐
 * chat-stream-plan.test.ts(AXY-41),词汇取 classroom-events.ts 契约。
 */
import { describe, expect, it } from "vitest";

import {
  CLASSROOM_CHANGED_ACTIONS,
  CLASSROOM_CHANGED_EVENT,
  CLASSROOM_DELETE_CONFIRM_EVENT,
} from "@/share/ai/classroom-events";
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
  return `data: {"type":"CUSTOM","name":"${name}","value":${JSON.stringify(value)},"id":"e-1","created_at":"2026-12-16T00:00:00Z","metadata":{}}\n\n`;
}

describe("createChatUiMessageStream 课堂代码事件映射", () => {
  it.each(CLASSROOM_CHANGED_ACTIONS)(
    "classroom_changed 动作 %s → 映射为 transient data-classroom-changed 块",
    async (action) => {
      const chunks = await collectChunks(
        createChatUiMessageStream(
          agentStream([
            customFrame(CLASSROOM_CHANGED_EVENT, {
              action,
              codeId: "code-1",
            }),
          ]),
        ),
      );

      expect(chunks).toEqual([
        {
          type: "data-classroom-changed",
          data: { action, codeId: "code-1" },
          transient: true,
        },
      ]);
    },
  );

  it("classroom_delete_confirm_requested → 映射为非 transient 确认卡片块", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          customFrame(CLASSROOM_DELETE_CONFIRM_EVENT, {
            requestId: "req-1",
            codeId: "code-1",
            codeName: "冒泡排序",
          }),
        ]),
      ),
    );

    expect(chunks).toEqual([
      {
        type: "data-classroom-delete-confirm",
        id: "req-1",
        data: {
          requestId: "req-1",
          codeId: "code-1",
          codeName: "冒泡排序",
        },
      },
    ]);
  });

  it("未知 CUSTOM 名仍静默跳过(既有口径不被课堂映射收窄)", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          customFrame("some_other_custom", { anything: 1 }),
          customFrame(CLASSROOM_CHANGED_EVENT, {
            action: "created",
            codeId: "code-1",
          }),
        ]),
      ),
    );

    expect(chunks).toEqual([
      {
        type: "data-classroom-changed",
        data: { action: "created", codeId: "code-1" },
        transient: true,
      },
    ]);
  });

  it("课堂代码事件不带 finish → 消费不提前终止(后继文本块继续映射)", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          customFrame(CLASSROOM_CHANGED_EVENT, {
            action: "updated",
            codeId: "code-1",
          }),
          'data: {"type":"REPLY_START","reply_id":"r-1","session_id":"s-1","name":"buddy","role":"assistant"}\n\n',
          'data: {"type":"REPLY_END","reply_id":"r-1","session_id":"s-1","finished_reason":"completed"}\n\n',
        ]),
      ),
    );

    expect(chunks).toEqual([
      {
        type: "data-classroom-changed",
        data: { action: "updated", codeId: "code-1" },
        transient: true,
      },
      { type: "start", messageId: "r-1" },
      { type: "finish" },
    ]);
  });
});
