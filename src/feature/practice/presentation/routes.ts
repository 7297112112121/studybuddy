/**
 * 文件作用:练习页 URL 参数解析(纯函数)——从页面薄壳透传的
 * searchParams 中解析练习范围;非法/缺参归 null,由组合层呈现入口提示。
 */
export type PracticeScopeParams = { subject: string; chapter: string };

/** 解析练习范围参数:subject/chapter 均为非空字符串时成立,否则 null。 */
export function parsePracticeScope(
  searchParams: Record<string, string | string[] | undefined>,
): PracticeScopeParams | null {
  const subject = searchParams.subject;
  const chapter = searchParams.chapter;
  if (
    typeof subject !== "string" ||
    typeof chapter !== "string" ||
    subject.length === 0 ||
    chapter.length === 0
  ) {
    return null;
  }
  return { subject, chapter };
}
