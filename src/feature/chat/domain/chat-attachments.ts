/**
 * 附件内容解析(域内纯计算):md/txt 按 UTF-8 文本直出;word(doc/docx)
 * 解析依赖经 ADR 选型后接入,接入前 word 一律按无法读取处理。
 */
import type { ChatAttachmentInput } from "@/feature/chat/validation";

/** 解析附件为文本;无法解析返回 null,上游据此标记失败态。 */
export async function extractAttachmentText(
  attachment: ChatAttachmentInput,
): Promise<string | null> {
  // TODO: md/txt 直读;word 解析库经依赖选型 ADR 定案后接入
  return null;
}
