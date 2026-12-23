/**
 * 课表 PDF 解析域(AXY-63,D-06 分层):
 * - 文本提取边界 extractPdfPageTexts:依赖库待 ADR(B-01),对上层只暴露
 *   带坐标文本项的分页结构;
 * - 规则解析 parseTimetablePdf:纯函数,由版面坐标识别表头列(星期一~日)、
 *   节次时间段与单元格课程信息,产出课程草稿或无法识别信号。
 */
import type { TimetableCourseInput } from "@/feature/calendar/validation";

/** 提取后的单个文本项:坐标为页面阅读坐标(x 向右、y 向下,单位由提取适配层归一)。 */
export type PdfTextItem = {
  text: string;
  x: number;
  y: number;
};

/** 提取后单页文本项集合。 */
export type PdfTextPage = {
  items: PdfTextItem[];
};

/** 规则解析产出的课程草稿(第 1 周周一由上传弹窗统一提供)。 */
export type TimetableCourseDraft = Omit<
  TimetableCourseInput,
  "firstWeekMonday"
>;

/** 解析结果:成功给出课程草稿列表;无法识别为课表版式返回 ok:false。 */
export type TimetablePdfParseResult =
  { ok: true; courses: TimetableCourseDraft[] } | { ok: false };

/** 文本提取边界:PDF 字节 → 分页带坐标文本项(库待 ADR,失败向上抛出由
 *  导入用例归一为识别失败字段级提示)。 */
export async function extractPdfPageTexts(
  _pdfBytes: Uint8Array,
): Promise<PdfTextPage[]> {
  throw new Error("Not implemented: extractPdfPageTexts");
}

/** 规则解析(纯函数):版面文本项 → 课程草稿列表或无法识别。
 *  单元格识别规则:表头列 x 定位星期一~星期日;左列节次时间定位起止时刻;
 *  单元格内首行为课程名,随后 `(x-y节)周次/.../场地:.../教师:...` 行解析
 *  起止周、单双周(缺省每周)与具体内容(`场地:…`/`教师:…` 以空格连接,缺失省略)。 */
export function parseTimetablePdf(
  _pages: PdfTextPage[],
): TimetablePdfParseResult {
  throw new Error("Not implemented: parseTimetablePdf");
}
