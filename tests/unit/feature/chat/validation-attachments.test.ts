/**
 * chat 附件校验契约测试:扩展名与 data URL 字节判定的纯函数出入对照
 * (it.each 逐案命名),触发 schema 附件分支的 safeParse 成败与产出,
 * 历史视图 file 部件与附件元 read-back 契约;消费方不另写平行校验链。
 */
import { describe, expect, it } from "vitest";

import {
  attachmentDataUrlByteSize,
  CHAT_ATTACHMENT_MAX_BYTES,
  CHAT_ATTACHMENT_MAX_COUNT,
  chatMessageViewSchema,
  chatMsgAttachmentMetasSchema,
  chatTriggerSchema,
  parseAttachmentExtension,
} from "@/feature/chat/validation";

const TEXT_PART = { type: "text", text: "总结一下" };

function filePart(filename: string, dataUrl: string) {
  return { type: "file", mediaType: "text/markdown", filename, url: dataUrl };
}

function triggerBody(url: string, count = 1) {
  return {
    agentId: "agt-1",
    sessionId: "s-1",
    messages: [
      {
        id: "m-1",
        role: "user",
        parts: [
          TEXT_PART,
          ...Array.from({ length: count }, () => filePart("讲义.md", url)),
        ],
      },
    ],
  };
}

describe("parseAttachmentExtension 扩展名判定", () => {
  it.each([
    ["讲义.docx", ".docx"],
    ["讲义.DOC", ".doc"],
    ["notes.md", ".md"],
    ["log.txt", ".txt"],
    ["deck.pdf", null],
    ["docx", null],
    ["", null],
  ])("%s → %s", (filename, expected) => {
    expect(parseAttachmentExtension(filename)).toBe(expected);
  });
});

describe("attachmentDataUrlByteSize 字节判定", () => {
  it.each([
    ["data:text/plain;base64,YWJj", 3],
    ["data:text/plain;base64,YQ==", 1],
    ["data:text/plain;base64,", 0],
    ["data:text/plain,abc", 0],
  ])("%s → %s 字节", (dataUrl, expected) => {
    expect(attachmentDataUrlByteSize(dataUrl)).toBe(expected);
  });
});

describe("chatTriggerSchema 附件分支", () => {
  const OK_URL = "data:text/markdown;base64,6ZmI5LiA6YCa";

  it("无附件纯文本:通过且 attachments 为空数组", () => {
    const result = chatTriggerSchema.safeParse({
      agentId: "agt-1",
      sessionId: "s-1",
      messages: [{ id: "m-1", role: "user", parts: [TEXT_PART] }],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.attachments).toEqual([]);
    }
  });

  it("合法附件:通过且派生 filename/mediaType/dataUrl", () => {
    const result = chatTriggerSchema.safeParse(triggerBody(OK_URL));
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.attachments).toEqual([
        { filename: "讲义.md", mediaType: "text/markdown", dataUrl: OK_URL },
      ]);
    }
  });

  it(`附件数超 ${CHAT_ATTACHMENT_MAX_COUNT}:拒绝并呈现数量文案键`, () => {
    const result = chatTriggerSchema.safeParse(triggerBody(OK_URL, 11));
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        "chat.error.attachmentTooMany",
      );
    }
  });

  it("扩展名不在允许清单:拒绝并呈现扩展名文案键", () => {
    const body = triggerBody(OK_URL);
    (
      body.messages[0]!.parts as Array<ReturnType<typeof filePart>>
    )[1]!.mediaType = "application/pdf";
    (body.messages[0]!.parts[1] as { filename?: string }).filename = "讲义.pdf";
    const result = chatTriggerSchema.safeParse(body);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        "chat.error.attachmentExtension",
      );
    }
  });

  it(`单文件恰好 ${CHAT_ATTACHMENT_MAX_BYTES} 字节:通过`, () => {
    const atLimit = `data:text/plain;base64,${Buffer.from(
      "A".repeat(51_200),
    ).toString("base64")}`;
    const result = chatTriggerSchema.safeParse(triggerBody(atLimit));
    expect(result.success).toBe(true);
  });

  it(`单文件超 ${CHAT_ATTACHMENT_MAX_BYTES} 字节:拒绝并呈现大小文案键`, () => {
    const oversized = `data:text/plain;base64,${"A".repeat(68268)}`;
    const result = chatTriggerSchema.safeParse(triggerBody(oversized));
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        "chat.error.attachmentTooLarge",
      );
    }
  });

  it("空文件(0 字节):拒绝并呈现空文件文案键", () => {
    const result = chatTriggerSchema.safeParse(
      triggerBody("data:text/plain;base64,"),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        "chat.error.attachmentEmpty",
      );
    }
  });
});

describe("chatMessageViewSchema 历史视图部件", () => {
  it("text 与 file 部件并存通过,file 部件状态缺省合法", () => {
    const result = chatMessageViewSchema.safeParse({
      id: "m-1",
      role: "user",
      parts: [
        { type: "file", mediaType: "text/markdown", filename: "讲义.md" },
        { type: "text", text: "总结一下" },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("file 部件缺失 filename:拒绝", () => {
    const result = chatMessageViewSchema.safeParse({
      id: "m-1",
      role: "user",
      parts: [{ type: "file", mediaType: "text/markdown" }],
    });
    expect(result.success).toBe(false);
  });

  it("附件元 read-back:status 枚举外拒绝", () => {
    expect(
      chatMsgAttachmentMetasSchema.safeParse([
        { filename: "讲义.md", mediaType: "text/markdown", status: "ok" },
      ]).success,
    ).toBe(true);
    expect(
      chatMsgAttachmentMetasSchema.safeParse([
        { filename: "讲义.md", mediaType: "text/markdown", status: "pending" },
      ]).success,
    ).toBe(false);
  });
});
