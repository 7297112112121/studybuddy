/**
 * 附件内容解析(域内纯计算):md/txt 按 UTF-8 文本直出;word(doc/docx)
 * 经 ADR-0046 双库进程内提取(docx=mammoth,doc=word-extractor),解析
 * 抛错一律归 null → 失败态,不阻断消息发送。
 */
import mammoth from "mammoth";
import WordExtractor from "word-extractor";

import {
  parseAttachmentExtension,
  type ChatAttachmentInput,
} from "@/feature/chat/validation";

const BASE64_MARKER = ";base64,";

/** word 解析器会话级实例(word-extractor 无状态,构造一次复用)。 */
const wordExtractor = new WordExtractor();

/** 解码 data URL 的 base64 载荷;非 base64 或坏载荷返回 null。 */
function decodeDataUrlBytes(dataUrl: string): Uint8Array | null {
  const markerAt = dataUrl.indexOf(BASE64_MARKER);
  if (markerAt < 0) return null;
  try {
    const binary = atob(dataUrl.slice(markerAt + BASE64_MARKER.length));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

/** word 附件文本提取(ADR-0046):docx 经 mammoth 直出纯文本,doc(OLE)
    经 word-extractor getBody;库抛错(畸形/损坏载荷)归 null。 */
async function extractWordText(
  extension: ".doc" | ".docx",
  bytes: Uint8Array,
): Promise<string | null> {
  try {
    if (extension === ".docx") {
      const result = await mammoth.extractRawText({
        buffer: Buffer.from(bytes),
      });
      return result.value;
    }
    const document = await wordExtractor.extract(Buffer.from(bytes));
    return document.getBody();
  } catch {
    return null;
  }
}

/** 解析附件为文本;无法解析返回 null,上游据此标记失败态。 */
export async function extractAttachmentText(
  attachment: ChatAttachmentInput,
): Promise<string | null> {
  const extension = parseAttachmentExtension(attachment.filename);
  if (extension === null) return null;
  const bytes = decodeDataUrlBytes(attachment.dataUrl);
  if (bytes === null) return null;
  if (extension === ".doc" || extension === ".docx") {
    return extractWordText(extension, bytes);
  }
  try {
    // fatal 解码:坏字节序列按损坏处理,不静默替换
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}
