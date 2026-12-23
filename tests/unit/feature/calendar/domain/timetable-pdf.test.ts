/**
 * 课表 PDF 规则解析单测(AXY-63 场景 T-04/T-05):
 * 合成版面文本项(无真实个人信息)→ 课程草稿;表头缺失/无课程 → 无法识别。
 * 文本提取库边界(extractPdfPageTexts)待 ADR,本单测只覆盖纯规则解析。
 */
import { describe, expect, it } from "vitest";

import {
  parseTimetablePdf,
  type PdfTextItem,
  type PdfTextPage,
} from "@/feature/calendar/domain/timetable-pdf";

const COL_X: Record<number, number> = {
  1: 120,
  2: 200,
  3: 280,
  4: 360,
  5: 440,
  6: 520,
  7: 600,
};

function headerItems(): PdfTextItem[] {
  return [
    { text: "时间段", x: 0, y: 0 },
    { text: "节次", x: 45, y: 0 },
    { text: "星期一", x: COL_X[1], y: 0 },
    { text: "星期二", x: COL_X[2], y: 0 },
    { text: "星期三", x: COL_X[3], y: 0 },
    { text: "星期四", x: COL_X[4], y: 0 },
    { text: "星期五", x: COL_X[5], y: 0 },
    { text: "星期六", x: COL_X[6], y: 0 },
    { text: "星期日", x: COL_X[7], y: 0 },
  ];
}

function periodItems(
  period: number,
  start: string,
  end: string,
  y: number,
): PdfTextItem[] {
  return [
    { text: String(period), x: 45, y },
    { text: start, x: 0, y: y - 2 },
    { text: end, x: 0, y: y + 4 },
  ];
}

function page(items: PdfTextItem[]): PdfTextPage {
  return { items };
}

describe("parseTimetablePdf:规则解析", () => {
  it("单门课程(1-2 节,1-16 周)→ 课程草稿(周几、起止时刻、起止周、场地+教师)", () => {
    const result = parseTimetablePdf([
      page([
        ...headerItems(),
        ...periodItems(1, "09:00", "09:40", 20),
        ...periodItems(2, "09:41", "10:20", 40),
        { text: "高等数学", x: COL_X[1], y: 20 },
        {
          text: "(1-2节)1-16周/校区:主校区/场地:A101/教师:张三/教学班:X1",
          x: COL_X[1],
          y: 30,
        },
      ]),
    ]);

    expect(result).toEqual({
      ok: true,
      courses: [
        {
          title: "高等数学",
          content: "场地:A101 教师:张三",
          weekday: 1,
          startTime: "09:00",
          endTime: "10:20",
          startWeek: 1,
          endWeek: 16,
          weekParity: "all",
        },
      ],
    });
  });

  it("单双周标注(1-16周(单))→ weekParity=odd;缺教师/场地按存在项拼接", () => {
    const result = parseTimetablePdf([
      page([
        ...headerItems(),
        ...periodItems(3, "10:40", "11:20", 60),
        ...periodItems(4, "11:21", "12:00", 80),
        { text: "离散数学", x: COL_X[3], y: 60 },
        {
          text: "(3-4节)1-16周(单)/场地:B203",
          x: COL_X[3],
          y: 70,
        },
      ]),
    ]);

    expect(result).toEqual({
      ok: true,
      courses: [
        {
          title: "离散数学",
          content: "场地:B203",
          weekday: 3,
          startTime: "10:40",
          endTime: "12:00",
          startWeek: 1,
          endWeek: 16,
          weekParity: "odd",
        },
      ],
    });
  });

  it("单元格跨页/无场地无教师 → content 为 null", () => {
    const result = parseTimetablePdf([
      page([...headerItems(), ...periodItems(5, "12:30", "13:10", 100)]),
      page([
        ...periodItems(6, "13:11", "13:50", 20),
        { text: "体育", x: COL_X[5], y: 20 },
        { text: "(5-6节)2-9周", x: COL_X[5], y: 30 },
      ]),
    ]);

    expect(result).toEqual({
      ok: true,
      courses: [
        {
          title: "体育",
          content: null,
          weekday: 5,
          startTime: "12:30",
          endTime: "13:50",
          startWeek: 2,
          endWeek: 9,
          weekParity: "all",
        },
      ],
    });
  });

  it("空页面或缺表头/无课程单元格 → 无法识别(ok:false)", () => {
    expect(parseTimetablePdf([])).toEqual({ ok: false });
    expect(
      parseTimetablePdf([page([{ text: "随便一段文字", x: 0, y: 0 }])]),
    ).toEqual({ ok: false });
    expect(
      parseTimetablePdf([
        page([...headerItems(), ...periodItems(1, "09:00", "09:40", 20)]),
      ]),
    ).toEqual({ ok: false });
  });
});
