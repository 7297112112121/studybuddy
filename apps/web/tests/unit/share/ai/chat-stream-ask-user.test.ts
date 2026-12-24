/**
 * chat-stream AskUser 转换红靶(AXY-67,D-02/D-03;场景 S08-S11/S21):
 * 挂起事件 → data-ask-user(pending) + finish;工具结果 → answered/deferred;
 * 非法参数不渲染可作答卡片且结束忙碌;旧三域删除确认 CUSTOM 事件不再产出部件。
 */
import { describe, expect, it } from "vitest";

import { createChatUiMessageStream } from "@/share/ai/chat-stream";
import type { AskUserQuestion } from "@/share/ai/ask-user";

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
): Promise<Array<Record<string, unknown>>> {
  const chunks: Array<Record<string, unknown>> = [];
  for await (const chunk of stream) {
    chunks.push(chunk as Record<string, unknown>);
  }
  return chunks;
}

const questions: AskUserQuestion[] = [
  {
    question: "今天先学哪一块?",
    header: "学习内容",
    context: null,
    options: [
      { label: "日历", description: "日程与计划" },
      { label: "题库", description: "刷题与错题" },
    ],
    multi_select: false,
  },
];

function requireFrame(toolCallId = "call-1", params: unknown = { questions }) {
  return `data: ${JSON.stringify({
    type: "REQUIRE_EXTERNAL_EXECUTION",
    reply_id: "reply-1",
    tool_calls: [
      {
        type: "tool_call",
        id: toolCallId,
        name: "AskUser",
        input: JSON.stringify(params),
      },
    ],
  })}\n\n`;
}

describe("chat-stream AskUser 挂起", () => {
  it("S08 AskUser 外部执行请求产出完整 pending data-ask-user 后以 finish 收尾", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(agentStream([requireFrame()])),
    );

    expect(chunks).toContainEqual({
      type: "data-ask-user",
      id: "call-1",
      data: {
        toolCallId: "call-1",
        replyId: "reply-1",
        status: "pending",
        questions,
        answers: null,
      },
    });
    expect(chunks.at(-1)).toEqual({ type: "finish" });
  });

  it("S08 非法 AskUser 参数不渲染可作答卡片但仍以 finish 结束忙碌", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([requireFrame("call-bad", { questions: [] })]),
      ),
    );

    expect(chunks.some((chunk) => chunk.type === "data-ask-user")).toBe(false);
    expect(chunks.at(-1)).toEqual({ type: "finish" });
  });

  it("S08 非 AskUser 外部工具不产出提问卡片并以 finish 收尾", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          `data: ${JSON.stringify({
            type: "REQUIRE_EXTERNAL_EXECUTION",
            reply_id: "reply-1",
            tool_calls: [
              {
                type: "tool_call",
                id: "call-other",
                name: "OtherTool",
                input: "{}",
              },
            ],
          })}\n\n`,
        ]),
      ),
    );

    expect(chunks.some((chunk) => chunk.type === "data-ask-user")).toBe(false);
    expect(chunks.at(-1)).toEqual({ type: "finish" });
  });
});

describe("chat-stream AskUser 结果更新", () => {
  it("S09 续流成功结果产出 answered 完整 data(含 questions) 并续写文本", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          `data: ${JSON.stringify({
            type: "TOOL_RESULT_END",
            reply_id: "reply-1",
            tool_call_id: "call-1",
            state: "success",
            metadata: {
              answers: [
                {
                  question: questions[0]!.question,
                  selected: ["日历"],
                  other: null,
                },
              ],
            },
          })}\n\n`,
          'data: {"type":"TEXT_BLOCK_DELTA","block_id":"b-1","delta":"好的"}\n\n',
          'data: {"type":"REPLY_END","reply_id":"reply-1","finished_reason":"completed"}\n\n',
        ]),
        {
          askUserInvocations: [
            { toolCallId: "call-1", replyId: "reply-1", questions },
          ],
        },
      ),
    );

    expect(chunks).toContainEqual({
      type: "data-ask-user",
      id: "call-1",
      data: {
        toolCallId: "call-1",
        replyId: "reply-1",
        status: "answered",
        questions,
        answers: [
          {
            question: questions[0]!.question,
            selected: ["日历"],
            other: null,
          },
        ],
      },
    });
    expect(chunks.at(-1)).toEqual({ type: "finish" });
  });

  it("S10 中断结果产出 deferred 完整 data(questions 保留,answers 空)", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          `data: ${JSON.stringify({
            type: "TOOL_RESULT_END",
            reply_id: "reply-1",
            tool_call_id: "call-1",
            state: "interrupted",
          })}\n\n`,
          'data: {"type":"REPLY_END","reply_id":"reply-1","finished_reason":"interrupted"}\n\n',
        ]),
        {
          askUserInvocations: [
            { toolCallId: "call-1", replyId: "reply-1", questions },
          ],
        },
      ),
    );

    expect(chunks).toContainEqual({
      type: "data-ask-user",
      id: "call-1",
      data: {
        toolCallId: "call-1",
        replyId: "reply-1",
        status: "deferred",
        questions,
        answers: null,
      },
    });
  });

  it("S11 EXTERNAL_EXECUTION_RESULT 回放同样产出 answered 更新", async () => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          `data: ${JSON.stringify({
            type: "EXTERNAL_EXECUTION_RESULT",
            reply_id: "reply-1",
            execution_results: [
              {
                type: "tool_result",
                id: "call-1",
                name: "AskUser",
                output: "",
                state: "success",
                metadata: {
                  answers: [
                    {
                      question: questions[0]!.question,
                      selected: ["题库"],
                      other: null,
                    },
                  ],
                },
              },
            ],
          })}\n\n`,
          'data: {"type":"REPLY_END","reply_id":"reply-1","finished_reason":"completed"}\n\n',
        ]),
        {
          askUserInvocations: [
            { toolCallId: "call-1", replyId: "reply-1", questions },
          ],
        },
      ),
    );

    expect(
      chunks.some(
        (chunk) =>
          chunk.type === "data-ask-user" &&
          (chunk.data as { status?: string }).status === "answered",
      ),
    ).toBe(true);
  });
});

describe("旧三域删除确认事件下线", () => {
  it.each([
    [
      "calendar_delete_confirm_requested",
      { requestId: "r-1", entryId: "e-1", title: "周会" },
    ],
    [
      "plan_delete_confirm_requested",
      { requestId: "r-1", planId: "p-1", planName: "冲刺" },
    ],
    [
      "classroom_delete_confirm_requested",
      { requestId: "r-1", codeId: "c-1", codeName: "main" },
    ],
  ])("S21 %s 不再产出任何确认卡片部件", async (name, value) => {
    const chunks = await collectChunks(
      createChatUiMessageStream(
        agentStream([
          `data: ${JSON.stringify({ type: "CUSTOM", name, value })}\n\n`,
          'data: {"type":"REPLY_END","reply_id":"reply-1","finished_reason":"completed"}\n\n',
        ]),
      ),
    );

    expect(
      chunks.some((chunk) => String(chunk.type).includes("delete-confirm")),
    ).toBe(false);
  });
});
