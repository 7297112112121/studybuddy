/**
 * 附件内容解析测试:md/txt 附件解析出 UTF-8 文本;word(doc/docx)经
 * ADR-0046 双库接入,库边界为被测层相邻依赖按分层 mock 边界桩定
 * (真实 OLE 样例不可测内构造),抛错归 null(失败态信号)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { extractAttachmentText } from "@/feature/chat/domain/chat-attachments";

const { extractRawTextMock, extractMock } = vi.hoisted(() => ({
  extractRawTextMock: vi.fn(),
  extractMock: vi.fn(),
}));

vi.mock("mammoth", () => ({
  default: { extractRawText: extractRawTextMock },
}));

vi.mock("word-extractor", () => ({
  default: class {
    extract = extractMock;
  },
}));

const DOCX_MEDIA_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function toBase64(text: string): string {
  return Buffer.from(text, "utf8").toString("base64");
}

describe("extractAttachmentText 附件解析", () => {
  beforeEach(() => {
    extractRawTextMock.mockReset();
    extractMock.mockReset();
  });

  it("md 附件解析出 UTF-8 文本", async () => {
    const dataUrl = `data:text/markdown;base64,${toBase64("# 第一章")}`;
    await expect(
      extractAttachmentText({
        filename: "讲义.md",
        mediaType: "text/markdown",
        dataUrl,
      }),
    ).resolves.toBe("# 第一章");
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
      extractAttachmentText({
        filename: "讲义.md",
        mediaType: "text/markdown",
        dataUrl: "data:text/plain,非base64载荷",
      }),
    ).resolves.toBeNull();
  });

  it("docx 附件经 mammoth 解析出纯文本", async () => {
    extractRawTextMock.mockResolvedValue({ value: "第一章 双库组合" });
    await expect(
      extractAttachmentText({
        filename: "讲义.docx",
        mediaType: DOCX_MEDIA_TYPE,
        dataUrl: `data:${DOCX_MEDIA_TYPE};base64,${toBase64("docx 载荷")}`,
      }),
    ).resolves.toBe("第一章 双库组合");
    const buffer = extractRawTextMock.mock.calls[0]![0].buffer as Buffer;
    expect(buffer.toString("utf8")).toBe("docx 载荷");
  });

  it("doc 附件经 word-extractor 解析出纯文本", async () => {
    extractMock.mockResolvedValue({ getBody: () => "OLE 正文" });
    await expect(
      extractAttachmentText({
        filename: "讲义.doc",
        mediaType: "application/msword",
        dataUrl: `data:application/msword;base64,${toBase64("doc 载荷")}`,
      }),
    ).resolves.toBe("OLE 正文");
    expect(extractMock.mock.calls[0]![0].toString("utf8")).toBe("doc 载荷");
  });

  it("docx 解析抛错返回 null(畸形载荷归失败态)", async () => {
    extractRawTextMock.mockRejectedValue(new Error("malformed docx"));
    await expect(
      extractAttachmentText({
        filename: "讲义.docx",
        mediaType: DOCX_MEDIA_TYPE,
        dataUrl: `data:${DOCX_MEDIA_TYPE};base64,${toBase64("PK")}`,
      }),
    ).resolves.toBeNull();
  });

  it("doc 解析抛错返回 null(畸形载荷归失败态)", async () => {
    extractMock.mockRejectedValue(new Error("malformed doc"));
    await expect(
      extractAttachmentText({
        filename: "讲义.doc",
        mediaType: "application/msword",
        dataUrl: `data:application/msword;base64,${toBase64("垃圾字节")}`,
      }),
    ).resolves.toBeNull();
  });
});
