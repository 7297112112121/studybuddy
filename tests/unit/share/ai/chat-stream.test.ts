/**
 * AgentEvent→UI message 流转换器测试(src/share/ai/chat-stream.ts):零桩直测,
 * 事件帧以字节流喂入,断言 UI 块序列(未知事件/心跳/坏帧跳过,失败收尾)。
 */
import { describe, expect, it } from "vitest";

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

describe("createChatUiMessageStream 事件转换", () => {
  it("回复开合与文本增量映射为 start/text/finish 块序列", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          'data: {"type":"REPLY_START","reply_id":"r-1","session_id":"s-1","name":"buddy","role":"assistant"}\n\n',
          'data: {"type":"TEXT_BLOCK_START","reply_id":"r-1","block_id":"b-1"}\n\n',
          'data: {"type":"TEXT_BLOCK_DELTA","reply_id":"r-1","block_id":"b-1","delta":"你好"}\n\n',
          'data: {"type":"TEXT_BLOCK_DELTA","reply_id":"r-1","block_id":"b-1","delta":"呀"}\n\n',
          'data: {"type":"TEXT_BLOCK_END","reply_id":"r-1","block_id":"b-1"}\n\n',
          'data: {"type":"REPLY_END","reply_id":"r-1","session_id":"s-1","finished_reason":"completed"}\n\n',
        ]),
      ),
    );

    expect(chunks).toEqual([
      { type: "start", messageId: "r-1" },
      { type: "text-start", id: "b-1" },
      { type: "text-delta", id: "b-1", delta: "你好" },
      { type: "text-delta", id: "b-1", delta: "呀" },
      { type: "text-end", id: "b-1" },
      { type: "finish" },
    ]);
  });

  it("finish 产出后主动终止上游消费(python 会话流长连接不闭合)", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode(
            'data: {"type":"REPLY_START","reply_id":"r-1","session_id":"s-1","name":"buddy","role":"assistant"}\n\n' +
              'data: {"type":"REPLY_END","reply_id":"r-1","session_id":"s-1","finished_reason":"completed"}\n\n',
          ),
        );
      },
      cancel() {
        cancelled = true;
      },
    });

    const chunks = await collectChunks(createChatUiMessageStream(body));

    expect(chunks[chunks.length - 1]).toEqual({ type: "finish" });
    expect(cancelled).toBe(true);
  });

  it("心跳注释、坏 JSON 帧与未知事件被跳过", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          ":\n\n",
          "data: not-json\n\n",
          'data: {"type":"THINKING_BLOCK_DELTA","reply_id":"r-1","block_id":"t-1","delta":"…"}\n\n',
          'data: {"type":"MODEL_CALL_START","reply_id":"r-1","model_name":"deepseek"}\n\n',
          'data: {"type":"REPLY_START","reply_id":"r-2","session_id":"s-1","name":"buddy","role":"assistant"}\n\n',
          'data: {"type":"REPLY_END","reply_id":"r-2","session_id":"s-1","finished_reason":"completed"}\n\n',
        ]),
      ),
    );

    expect(chunks).toEqual([
      { type: "start", messageId: "r-2" },
      { type: "finish" },
    ]);
  });

  it("error 收尾写错误块与 finish", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          'data: {"type":"REPLY_START","reply_id":"r-1","session_id":"s-1","name":"buddy","role":"assistant"}\n\n',
          'data: {"type":"REPLY_END","reply_id":"r-1","session_id":"s-1","finished_reason":"error","error":null}\n\n',
        ]),
      ),
    );

    expect(chunks).toEqual([
      { type: "start", messageId: "r-1" },
      { type: "error", errorText: "AI_REPLY_FAILED" },
      { type: "finish" },
    ]);
  });

  it("队列入座失败(chat_input_failed)写错误块与 finish", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          'data: {"type":"CUSTOM","name":"chat_input_failed","value":{"session_id":"s-1"},"id":"e-1","created_at":"2026-12-01T00:00:00Z","metadata":{}}\n\n',
        ]),
      ),
    );

    expect(chunks).toEqual([
      { type: "error", errorText: "AI_REPLY_FAILED" },
      { type: "finish" },
    ]);
  });
});
