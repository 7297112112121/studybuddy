/**
 * agent-client 附件装配与历史还原测试:触发端点 list[Msg] 装载(主消息
 * 元数据 + 独立附件消息文本标记),历史读端点附件消息滤除与 file 部件
 * 还原;fetch 全桩,真实链路归接口轨。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { listSessionMessages, triggerChat } from "@/share/ai/agent-client";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(response: Response) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const OK_ATTACHMENT = {
  filename: "讲义.md",
  mediaType: "text/markdown",
  status: "ok" as const,
  text: "# 第一章",
};
const FAILED_ATTACHMENT = {
  filename: "讲义.docx",
  mediaType:
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  status: "failed" as const,
  text: null,
};

describe("triggerChat 附件装配", () => {
  it("主消息携附件元数据,附件独立 Msg 逐条随后", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        status: "queued",
        session_id: "s-1",
        queue_item_id: null,
      }),
    );

    await triggerChat(
      {
        agentId: "agt-1",
        sessionId: "s-1",
        text: "总结一下",
        senderName: "user",
        attachments: [OK_ATTACHMENT, FAILED_ATTACHMENT],
      },
      "cookie-a=1",
    );

    const body = JSON.parse(
      (fetchMock.mock.calls[0]?.[1] as RequestInit).body as string,
    );
    expect(body.input).toEqual([
      {
        name: "user",
        role: "user",
        content: [{ type: "text", text: "总结一下" }],
        metadata: {
          attachments: [
            {
              filename: "讲义.md",
              mediaType: "text/markdown",
              status: "ok",
            },
            {
              filename: "讲义.docx",
              mediaType:
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
              status: "failed",
            },
          ],
        },
      },
      {
        name: "attachment",
        role: "user",
        content: [{ type: "text", text: "【附件】讲义.md\n# 第一章" }],
      },
      {
        name: "attachment",
        role: "user",
        content: [{ type: "text", text: "【附件·无法读取】讲义.docx" }],
      },
    ]);
  });
});

describe("listSessionMessages 附件还原", () => {
  it("附件消息整条滤除,主消息元数据还原为 file 部件前置", async () => {
    stubFetch(
      jsonResponse({
        messages: [
          {
            id: "msg-att",
            role: "user",
            name: "attachment",
            content: [{ type: "text", text: "【附件】讲义.md\n# 第一章" }],
          },
          {
            id: "msg-main",
            role: "user",
            name: "user",
            content: [{ type: "text", text: "总结一下" }],
            metadata: {
              attachments: [
                {
                  filename: "讲义.md",
                  mediaType: "text/markdown",
                  status: "ok",
                },
                {
                  filename: "讲义.docx",
                  mediaType: "text/plain",
                  status: "failed",
                },
              ],
            },
          },
          {
            id: "msg-old",
            role: "assistant",
            content: [{ type: "text", text: "这是回复" }],
          },
        ],
        event_cursor: null,
        is_running: false,
        has_more: false,
      }),
    );

    const views = await listSessionMessages("agt-1", "s-1", "cookie-a=1");

    expect(views).toEqual([
      {
        id: "msg-main",
        role: "user",
        parts: [
          {
            type: "file",
            mediaType: "text/markdown",
            filename: "讲义.md",
            status: "ok",
          },
          {
            type: "file",
            mediaType: "text/plain",
            filename: "讲义.docx",
            status: "failed",
          },
          { type: "text", text: "总结一下" },
        ],
        createdAt: undefined,
      },
      {
        id: "msg-old",
        role: "assistant",
        parts: [{ type: "text", text: "这是回复" }],
        createdAt: undefined,
      },
    ]);
  });

  it("无附件元数据的老载荷:纯 text 部件,行为不变", async () => {
    stubFetch(
      jsonResponse({
        messages: [
          {
            id: "msg-1",
            role: "user",
            content: [{ type: "text", text: "你好" }],
          },
        ],
        event_cursor: null,
        is_running: false,
        has_more: false,
      }),
    );

    await expect(
      listSessionMessages("agt-1", "s-1", "cookie-a=1"),
    ).resolves.toEqual([
      {
        id: "msg-1",
        role: "user",
        parts: [{ type: "text", text: "你好" }],
        createdAt: undefined,
      },
    ]);
  });
});
