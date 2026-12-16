/**
 * 附件内容解析测试:md/txt 附件解析出 UTF-8 文本(实现落地的红靶),
 * 无法解析的载荷返回 null(word 解析库经依赖选型 ADR 接入后按同口径
 * 补充 word 用例)。
 */
import { describe, expect, it } from "vitest";

import { extractAttachmentText } from "@/feature/chat/domain/chat-attachments";

function attachmentOf(dataUrl: string) {
  return { filename: "讲义.md", mediaType: "text/markdown", dataUrl };
}

function toBase64(text: string): string {
  return Buffer.from(text, "utf8").toString("base64");
}

describe("extractAttachmentText 附件解析", () => {
  it("md 附件解析出 UTF-8 文本", async () => {
    const dataUrl = `data:text/markdown;base64,${toBase64("# 第一章")}`;
    await expect(extractAttachmentText(attachmentOf(dataUrl))).resolves.toBe(
      "# 第一章",
    );
  });

  it("txt 附件解析出 UTF-8 文本", async () => {
    const text = "第三章 期末复习要点";
    const dataUrl = `data:text/plain;base64,${toBase64(text)}`;
    await expect(
      extractAttachmentText({
        filename: "要点.txt",
        mediaType: "text/plain",
        dataUrl,
      }),
    ).resolves.toBe(text);
  });

  it("无法解析的载荷返回 null(失败态信号)", async () => {
    await expect(
      extractAttachmentText(attachmentOf("data:text/plain,非base64载荷")),
    ).resolves.toBeNull();
  });
});
