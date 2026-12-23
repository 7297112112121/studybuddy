/**
 * 课表 PDF 解析域(AXY-63,D-06 分层):
 * - 文本提取边界 extractPdfPageTexts:依赖库待 ADR(B-01),对上层只暴露
 *   带坐标文本项的分页结构;
 * - 规则解析 parseTimetablePdf:纯函数,由版面坐标识别表头列(星期一~日)、
 *   节次时间段与单元格课程信息,产出课程草稿或无法识别信号。
 */
import { createRequire } from "node:module";
import path from "node:path";

import type {
  TimetableCourseInput,
  TimetableWeekParity,
} from "@/feature/calendar/validation";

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

const WEEKDAY_LABELS = [
  "星期一",
  "星期二",
  "星期三",
  "星期四",
  "星期五",
  "星期六",
  "星期日",
] as const;

const PERIOD_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const PERIOD_NUMBER_RE = /^\d{1,2}$/;
const COURSE_META_RE =
  /^\((\d+)-(\d+)节\)\s*(?:第)?(\d+)(?:-(\d+))?周\s*(?:[（(](单|双)[）)]|(单周|双周))?(.*)$/;

type PeriodTime = { start: string; end: string };

const require = createRequire(import.meta.url);
// 字面量 require.resolve 会被打包器静态改写为 external 标记串,导致 pdfjs
// 资源目录落空、中文 PDF 提取空文本;别名调用保持运行时解析。
const resolveModule = require.resolve.bind(require);

/** pdfjs-dist 包内资源目录(cmaps/standard_fonts)的本地文件路径;Node 侧
 *  pdfjs 用 fs 读取,URL 必须保留正斜杠且以斜杠结尾。 */
function pdfjsAssetUrl(assetDir: string): string {
  const packageDir = path
    .dirname(resolveModule("pdfjs-dist/package.json"))
    .replaceAll("\\", "/");
  return `${packageDir}/${assetDir}/`;
}

/** 文本提取边界(ADR-0053):PDF 字节 → 分页带坐标文本项。经 pdfjs-dist
 *  legacy Node 构建提取,坐标经页面 viewport 变换归一为阅读坐标(x 向右、
 *  y 向下);失败向上抛出由导入用例归一为识别失败字段级提示。 */
export async function extractPdfPageTexts(
  pdfBytes: Uint8Array,
): Promise<PdfTextPage[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loadingTask = pdfjs.getDocument({
    // 复制一份按 pdfjs 约定可转移的 TypedArray,不消耗调用方字节
    data: new Uint8Array(pdfBytes),
    cMapUrl: pdfjsAssetUrl("cmaps"),
    cMapPacked: true,
    standardFontDataUrl: pdfjsAssetUrl("standard_fonts"),
    wasmUrl: pdfjsAssetUrl("wasm"),
    useWasm: false,
    verbosity: pdfjs.VerbosityLevel.ERRORS,
  });
  try {
    const document = await loadingTask.promise;
    const pages: PdfTextPage[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const [xa, xb, xc, xd, xe, xf] = viewport.transform;
      const content = await page.getTextContent();
      const items: PdfTextItem[] = [];
      for (const entry of content.items) {
        if (!("str" in entry)) continue;
        const text = entry.str;
        if (text.trim() === "") continue;
        const translateX = entry.transform[4];
        const translateY = entry.transform[5];
        items.push({
          text,
          x: xa * translateX + xc * translateY + xe,
          y: xb * translateX + xd * translateY + xf,
        });
      }
      pages.push({ items });
    }
    return pages;
  } finally {
    await loadingTask.destroy();
  }
}

/** 规则解析(纯函数):版面文本项 → 课程草稿列表或无法识别。
 *  单元格识别规则:表头列 x 定位星期一~星期日;左列节次时间定位起止时刻;
 *  单元格内首行为课程名,随后 `(x-y节)周次/.../场地:.../教师:...` 行解析
 *  起止周、单双周(缺省每周)与具体内容(`场地:…`/`教师:…` 以空格连接,缺失省略)。 */
export function parseTimetablePdf(
  pages: PdfTextPage[],
): TimetablePdfParseResult {
  if (pages.length === 0) return { ok: false };
  const columnX = findWeekdayColumns(pages);
  if (columnX === null) return { ok: false };
  const periods = collectPeriodTimes(pages, columnX);
  const courses: TimetableCourseDraft[] = [];

  // 按星期列跨页串接(页序优先、页内按 y 再 x 排序):允许同一单元格
  // 课程内容从上一页延续到下一页
  const itemsByWeekday = new Map<number, PdfTextItem[]>();
  for (const page of pages) {
    for (const [weekday, items] of groupCellItemsByWeekday(
      page.items,
      columnX,
    )) {
      const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
      const list = itemsByWeekday.get(weekday) ?? [];
      list.push(...sorted);
      itemsByWeekday.set(weekday, list);
    }
  }
  for (const [weekday, items] of itemsByWeekday) {
    courses.push(...parseWeekdayCell(weekday, items, periods));
  }

  if (courses.length === 0) return { ok: false };
  return { ok: true, courses };
}

/** 从任一页表头定位星期一~日列 x 坐标;缺表头返回 null。 */
function findWeekdayColumns(
  pages: PdfTextPage[],
): Record<number, number> | null {
  for (const page of pages) {
    const found: Record<number, number> = {};
    for (const item of page.items) {
      const index = WEEKDAY_LABELS.indexOf(
        item.text.trim() as (typeof WEEKDAY_LABELS)[number],
      );
      if (index !== -1) found[index + 1] = item.x;
    }
    if (Object.keys(found).length === WEEKDAY_LABELS.length) return found;
  }
  return null;
}

/** 汇总各页左列节次编号 → 起止时刻(跨页节次共用一张表)。
 *  左列带为星期列左侧区域;时间项与节次编号按 y 顺序配对(每节次
 *  start/end 两项),不足时回退为同高邻近配对(±10)。 */
function collectPeriodTimes(
  pages: PdfTextPage[],
  columnX: Record<number, number>,
): Map<number, PeriodTime> {
  const periods = new Map<number, PeriodTime>();
  const minColumnX = Math.min(...Object.values(columnX));
  for (const page of pages) {
    const numberItems = page.items
      .filter(
        (item) =>
          PERIOD_NUMBER_RE.test(item.text.trim()) &&
          item.x >= 0 &&
          item.x < minColumnX,
      )
      .sort((a, b) => a.y - b.y);
    const timeItems = page.items
      .filter(
        (item) =>
          PERIOD_TIME_RE.test(item.text.trim()) &&
          item.x >= 0 &&
          item.x < minColumnX,
      )
      .sort((a, b) => a.y - b.y);
    if (numberItems.length === 0) continue;

    if (timeItems.length === numberItems.length * 2) {
      const paired: Array<{ period: number; time: PeriodTime }> = [];
      let ordered = true;
      for (let index = 0; index < numberItems.length; index++) {
        const start = timeItems[index * 2].text.trim();
        const end = timeItems[index * 2 + 1].text.trim();
        if (end <= start) {
          ordered = false;
          break;
        }
        paired.push({
          period: Number(numberItems[index].text.trim()),
          time: { start, end },
        });
      }
      if (ordered) {
        for (const entry of paired) {
          periods.set(entry.period, entry.time);
        }
        continue;
      }
    }

    for (const numberItem of numberItems) {
      const nearTimes = timeItems
        .filter((time) => Math.abs(time.y - numberItem.y) <= 10)
        .sort((a, b) => a.y - b.y);
      if (nearTimes.length < 2) continue;
      periods.set(Number(numberItem.text.trim()), {
        start: nearTimes[0].text.trim(),
        end: nearTimes[nearTimes.length - 1].text.trim(),
      });
    }
  }
  return periods;
}

/** 将单页文本项按最近星期列分组(忽略表头/左侧节次时间列)。 */
function groupCellItemsByWeekday(
  items: PdfTextItem[],
  columnX: Record<number, number>,
): Map<number, PdfTextItem[]> {
  const minColumnX = Math.min(...Object.values(columnX));
  const maxColumnX = Math.max(...Object.values(columnX));
  const result = new Map<number, PdfTextItem[]>();
  for (const item of items) {
    const text = item.text.trim();
    if (text === "") continue;
    if (text === "时间段" || text === "节次") continue;
    if ((WEEKDAY_LABELS as readonly string[]).includes(text)) continue;
    if (item.x < minColumnX - 40 || item.x > maxColumnX + 80) continue;
    let nearestWeekday: number | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const [weekday, x] of Object.entries(columnX)) {
      const distance = Math.abs(item.x - x);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestWeekday = Number(weekday);
      }
    }
    if (nearestWeekday === null || nearestDistance > 60) continue;
    const list = result.get(nearestWeekday) ?? [];
    list.push(item);
    result.set(nearestWeekday, list);
  }
  return result;
}

/** 解析一个星期的文本项流:元信息行 `(x-y节)...周` 定界课程块,
 *  其前一条为课程名,其后到下一课程名之前的行并入具体内容(`场地`/`教师`
 *  可被行拆分为多段);跨页延续行按串接顺序归入上一课程块。 */
function parseWeekdayCell(
  weekday: number,
  items: PdfTextItem[],
  periods: Map<number, PeriodTime>,
): TimetableCourseDraft[] {
  const metaIndexes: number[] = [];
  for (let index = 0; index < items.length; index++) {
    if (COURSE_META_RE.test(items[index].text.trim())) {
      metaIndexes.push(index);
    }
  }

  const courses: TimetableCourseDraft[] = [];
  for (let k = 0; k < metaIndexes.length; k++) {
    const metaIndex = metaIndexes[k];
    const meta = COURSE_META_RE.exec(items[metaIndex].text.trim());
    if (meta === null) continue;
    const titleIndex = metaIndex - 1;
    if (titleIndex < 0) continue;
    const title = items[titleIndex].text.trim();
    if (title === "" || COURSE_META_RE.test(title)) continue;

    const hasNext = k + 1 < metaIndexes.length;
    const continuationEnd = hasNext ? metaIndexes[k + 1] - 1 : items.length;
    const restParts: string[] = [meta[7] ?? ""];
    for (let index = metaIndex + 1; index < continuationEnd; index++) {
      restParts.push(items[index].text.trim());
    }
    const course = buildDraft(
      weekday,
      title,
      meta,
      periods,
      restParts.join(""),
    );
    if (course !== null) courses.push(course);
  }
  return courses;
}

/** 由课程名 + 正则捕获组 + 节次时刻表组装草稿。 */
function buildDraft(
  weekday: number,
  title: string,
  meta: RegExpExecArray,
  periods: Map<number, PeriodTime>,
  rest: string,
): TimetableCourseDraft | null {
  const startPeriod = Number(meta[1]);
  const endPeriod = Number(meta[2]);
  const startPeriodTime = periods.get(startPeriod);
  const endPeriodTime = periods.get(endPeriod);
  if (startPeriodTime === undefined || endPeriodTime === undefined) {
    return null;
  }
  const startWeek = Number(meta[3]);
  const endWeek = meta[4] === undefined ? startWeek : Number(meta[4]);
  const parityToken = meta[5] ?? meta[6] ?? "";
  const weekParity: TimetableWeekParity =
    parityToken === "单" || parityToken === "单周"
      ? "odd"
      : parityToken === "双" || parityToken === "双周"
        ? "even"
        : "all";
  const place = /场地[:：]\s*([^/]+)/.exec(rest)?.[1]?.trim();
  const teacher = /教师[:：]\s*([^/]+)/.exec(rest)?.[1]?.trim();
  const contentParts: string[] = [];
  if (place) contentParts.push(`场地:${place}`);
  if (teacher) contentParts.push(`教师:${teacher}`);
  return {
    title,
    content: contentParts.length === 0 ? null : contentParts.join(" "),
    weekday,
    startTime: startPeriodTime.start,
    endTime: endPeriodTime.end,
    startWeek,
    endWeek,
    weekParity,
  };
}
