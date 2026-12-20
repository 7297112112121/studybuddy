/**
 * /api/chat 附件触发端点直调接口测试:附件校验拒绝臂(INVALID_INPUT +
 * 文案键)与合法附件的解析装配(桩接 python agent-client——消息落库在
 * 框架库,归 python 持有,Next 侧以装配入参断言,真实落库归 e2e/人工)。
 * md 附件解析出文本的状态判定为红靶(word 解析库经依赖选型 ADR 接入)。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, agentClientMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  agentClientMocks: {
    getSessionEventCursor: vi.fn(),
    triggerChat: vi.fn(),
    subscribeSessionStream: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/share/ai/agent-client", () => agentClientMocks);

import { POST } from "@/app/api/chat/route";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";

const ORIGIN = "http://localhost";

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  agentClientMocks.getSessionEventCursor.mockReset();
  agentClientMocks.triggerChat.mockReset();
  agentClientMocks.subscribeSessionStream.mockReset();
  const session: AuthSession = {
    user: { id: "u-1", name: "学生", username: "stu", role: "user" },
    session: { id: "s1", userId: "u-1", expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
  agentClientMocks.getSessionEventCursor.mockResolvedValue(null);
  agentClientMocks.subscribeSessionStream.mockResolvedValue(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.close();
      },
    }),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

function triggerBody(
  files: Array<{ filename: string; url: string; mediaType?: string }>,
) {
  return {
    agentId: "agt-1",
    sessionId: "s-1",
    messages: [
      {
        id: "m-1",
        role: "user",
        parts: [
          { type: "text", text: "总结一下" },
          ...files.map((file) => ({
            type: "file",
            mediaType: file.mediaType ?? "text/markdown",
            filename: file.filename,
            url: file.url,
          })),
        ],
      },
    ],
  };
}

function postJson(body: unknown): Promise<Response> {
  return POST(
    new Request(`${ORIGIN}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "c=1" },
      body: JSON.stringify(body),
    }),
  );
}

describe("POST /api/chat 附件校验拒绝臂", () => {
  it("扩展名不在允许清单 → 400 INVALID_INPUT + 附件文案键", async () => {
    const response = await postJson(
      triggerBody([
        { filename: "讲义.pdf", url: "data:application/pdf;base64,YWJj" },
      ]),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { attachments: "chat.error.attachmentExtension" },
    });
  });

  it("附件数超上限 → 400 INVALID_INPUT + 数量文案键", async () => {
    const file = { filename: "讲义.md", url: "data:text/plain;base64,YWJj" };
    const response = await postJson(
      triggerBody(Array.from({ length: 11 }, () => file)),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { attachments: "chat.error.attachmentTooMany" },
    });
  });

  it("单文件超 50KB → 400 INVALID_INPUT + 大小文案键", async () => {
    const response = await postJson(
      triggerBody([
        {
          filename: "讲义.md",
          url: `data:text/plain;base64,${"A".repeat(68268)}`,
        },
      ]),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { attachments: "chat.error.attachmentTooLarge" },
    });
  });

  it("空文件 → 400 INVALID_INPUT + 空文件文案键", async () => {
    const response = await postJson(
      triggerBody([{ filename: "讲义.md", url: "data:text/plain;base64," }]),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { attachments: "chat.error.attachmentEmpty" },
    });
  });
});

describe("POST /api/chat 合法附件装配", () => {
  function toBase64(text: string): string {
    return Buffer.from(text, "utf8").toString("base64");
  }

  it("md 附件解析出文本并以可引用状态装配触发", async () => {
    const dataUrl = `data:text/markdown;base64,${toBase64("# 第一章")}`;
    const response = await postJson(
      triggerBody([{ filename: "讲义.md", url: dataUrl }]),
    );
    expect(response.status).toBe(200);
    expect(agentClientMocks.triggerChat).toHaveBeenCalledWith(
      {
        agentId: "agt-1",
        sessionId: "s-1",
        text: "总结一下",
        senderName: "user",
        attachments: [
          {
            filename: "讲义.md",
            mediaType: "text/markdown",
            status: "ok",
            text: "# 第一章",
          },
        ],
      },
      "c=1",
    );
  });

  it("混合附件:md 可引用,解析不出文本的附件按无法读取装配", async () => {
    const response = await postJson(
      triggerBody([
        {
          filename: "讲义.md",
          url: `data:text/markdown;base64,${toBase64("# 第一章")}`,
        },
        {
          filename: "讲义.docx",
          mediaType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          url: `data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,${btoa("PK")}`,
        },
      ]),
    );
    expect(response.status).toBe(200);
    expect(agentClientMocks.triggerChat).toHaveBeenCalledWith(
      expect.objectContaining({
        attachments: [
          expect.objectContaining({ filename: "讲义.md", status: "ok" }),
          expect.objectContaining({
            filename: "讲义.docx",
            status: "failed",
          }),
        ],
      }),
      "c=1",
    );
  });

  it("失败装配:响应流写入附件状态瞬态部件(仅失败项,携消息内序号)", async () => {
    const response = await postJson(
      triggerBody([
        {
          filename: "讲义.md",
          url: `data:text/markdown;base64,${toBase64("# 第一章")}`,
        },
        {
          filename: "讲义.docx",
          mediaType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          url: `data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,${btoa("PK")}`,
        },
      ]),
    );
    expect(response.status).toBe(200);
    const chunks = (await response.text())
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => line.slice("data: ".length))
      .filter((payload) => payload.trim() !== "[DONE]")
      .map((payload) => JSON.parse(payload));
    const statusChunk = chunks.find(
      (chunk) => chunk.type === "data-attachment-status",
    );
    expect(statusChunk).toMatchObject({
      data: { failed: [{ filename: "讲义.docx", index: 1 }] },
    });
  });
});
