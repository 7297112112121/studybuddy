/**
 * 计划 AI 写链路事件映射测试(src/share/ai/chat-stream.ts 计划 CUSTOM 事件):
 * 零桩直测,事件帧以字节流喂入,断言 UI 块序列——变更事件映射为 transient
 * data part(不入消息历史),确认卡片事件映射为非 transient data part
 * (留存对话流);未知 CUSTOM 名仍静默跳过。形态对齐
 * chat-stream-calendar.test.ts(AXY-35),词汇取 plan-events.ts 契约。
 */
import { describe, expect, it } from "vitest";

import {
  PLAN_CHANGED_EVENT,
  PLAN_DELETE_CONFIRM_EVENT,
} from "@/share/ai/plan-events";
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

describe("createChatUiMessageStream 计划事件映射", () => {
  it("plan_changed 写成功 → 映射为 transient data-plan-changed 块", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          customFrame(PLAN_CHANGED_EVENT, {
            action: "created",
            planId: "plan-1",
            entryId: null,
          }),
        ]),
      ),
    );

    expect(chunks).toEqual([
      {
        type: "data-plan-changed",
        data: { action: "created", planId: "plan-1", entryId: null },
        transient: true,
      },
    ]);
  });

  it.each(["collected", "removed"] as const)(
    "plan_changed 归属动作 %s → 载荷含计划与日程标识,原样进入 data part",
    async (action) => {
      const chunks = await collectChunks(
        createChatUiMessageStream(
          agentStream([
            customFrame(PLAN_CHANGED_EVENT, {
              action,
              planId: "plan-1",
              entryId: "entry-2",
            }),
          ]),
        ),
      );

      expect(chunks).toEqual([
        {
          type: "data-plan-changed",
          data: { action, planId: "plan-1", entryId: "entry-2" },
          transient: true,
        },
      ]);
    },
  );

  it("plan_delete_confirm_requested → 映射为非 transient 确认卡片块", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          customFrame(PLAN_DELETE_CONFIRM_EVENT, {
            requestId: "req-1",
            planId: "plan-1",
            planName: "三周复习计划",
          }),
        ]),
      ),
    );

    expect(chunks).toEqual([
      {
        type: "data-plan-delete-confirm",
        id: "req-1",
        data: {
          requestId: "req-1",
          planId: "plan-1",
          planName: "三周复习计划",
        },
      },
    ]);
  });

  it("未知 CUSTOM 名仍静默跳过(既有口径不被计划映射收窄)", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          customFrame("some_other_custom", { anything: 1 }),
          customFrame(PLAN_CHANGED_EVENT, {
            action: "created",
            planId: "plan-1",
            entryId: null,
          }),
        ]),
      ),
    );

    expect(chunks).toEqual([
      {
        type: "data-plan-changed",
        data: { action: "created", planId: "plan-1", entryId: null },
        transient: true,
      },
    ]);
  });

  it("计划事件不带 finish → 消费不提前终止(后继文本块继续映射)", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          customFrame(PLAN_CHANGED_EVENT, {
            action: "updated",
            planId: "plan-1",
            entryId: null,
          }),
          'data: {"type":"REPLY_START","reply_id":"r-1","session_id":"s-1","name":"buddy","role":"assistant"}\n\n',
          'data: {"type":"REPLY_END","reply_id":"r-1","session_id":"s-1","finished_reason":"completed"}\n\n',
        ]),
      ),
    );

    expect(chunks).toEqual([
      {
        type: "data-plan-changed",
        data: { action: "updated", planId: "plan-1", entryId: null },
        transient: true,
      },
      { type: "start", messageId: "r-1" },
      { type: "finish" },
    ]);
  });
});
