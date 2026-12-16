/**
 * 出题 AI 写链路事件映射测试(src/share/ai/chat-stream.ts 出题 CUSTOM
 * 事件):零桩直测,事件帧以字节流喂入,断言 UI 块序列——三个出题事件
 * 均映射为 transient data part(不入消息历史),载荷偏离契约与未知
 * CUSTOM 名静默跳过。形态对齐 chat-stream-plan.test.ts,词汇取
 * bank-events.ts 契约。
 */
import { describe, expect, it } from "vitest";

import {
  QUIZ_CHANGED_EVENT,
  QUIZ_FAILED_EVENT,
  QUIZ_STARTED_EVENT,
} from "@/share/ai/bank-events";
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

describe("createChatUiMessageStream 出题事件映射", () => {
  it("quiz_started → 映射为 transient data-quiz-started 块,载荷原样进入", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          customFrame(QUIZ_STARTED_EVENT, {
            subject: "计算机网络",
            chapter: "第三章",
          }),
        ]),
      ),
    );

    expect(chunks).toEqual([
      {
        type: "data-quiz-started",
        data: { subject: "计算机网络", chapter: "第三章" },
        transient: true,
      },
    ]);
  });

  it("quiz_changed → 映射为 transient data-quiz-changed 块(含入库数量)", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          customFrame(QUIZ_CHANGED_EVENT, {
            subject: "计算机网络",
            chapter: "第三章",
            count: 2,
          }),
        ]),
      ),
    );

    expect(chunks).toEqual([
      {
        type: "data-quiz-changed",
        data: { subject: "计算机网络", chapter: "第三章", count: 2 },
        transient: true,
      },
    ]);
  });

  it("quiz_failed → 映射为 transient data-quiz-failed 块(原因码原样)", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          customFrame(QUIZ_FAILED_EVENT, { reason: "STORE_FAILED" }),
        ]),
      ),
    );

    expect(chunks).toEqual([
      {
        type: "data-quiz-failed",
        data: { reason: "STORE_FAILED" },
        transient: true,
      },
    ]);
  });

  it.each([
    ["quiz_started 缺章节", QUIZ_STARTED_EVENT, { subject: "计算机网络" }],
    [
      "quiz_changed 计数越域(零题)",
      QUIZ_CHANGED_EVENT,
      { subject: "计算机网络", chapter: "第三章", count: 0 },
    ],
    ["quiz_failed 缺原因", QUIZ_FAILED_EVENT, {}],
  ])("载荷偏离契约(%s)→ 静默跳过不产出块", async (_label, event, payload) => {
    const chunks = await collectChunks(
      createChatUiMessageStream(agentStream([customFrame(event, payload)])),
    );

    expect(chunks).toEqual([]);
  });

  it("未知 CUSTOM 名静默跳过,不产出块", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(agentStream([customFrame("quiz_unknown", {})])),
    );

    expect(chunks).toEqual([]);
  });
});
