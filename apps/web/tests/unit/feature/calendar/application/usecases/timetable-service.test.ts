/**
 * 课表写路径 service 单测(AXY-63 场景 T-06~T-13):
 * 手动创建/整门更新/整门删除/PDF 上传导入(提取失败、解析无法识别、
 * 草稿校验失败整份不写、单事务批量写入、重复上传不去重)。
 * 桩接相邻层 @/config/db 与提取边界 extractPdfPageTexts;规则解析用真实现
 * + 合成版面 fixture。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import { timetableCourse } from "@/db/schema";
import type {
  PdfTextPage,
  TimetableCourseDraft,
} from "@/feature/calendar/domain/timetable-pdf";

const { extractMock } = vi.hoisted(() => ({ extractMock: vi.fn() }));

vi.mock("@/config/db", () => ({
  db: {
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  },
}));

vi.mock("@/feature/calendar/domain/timetable-pdf", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/feature/calendar/domain/timetable-pdf")
    >();
  return { ...actual, extractPdfPageTexts: extractMock };
});

import {
  createTimetableCourse,
  deleteTimetableCourse,
  importTimetableCoursesFromPdf,
  updateTimetableCourse,
} from "@/feature/calendar/application/usecases/timetable-service";

const insertMock = vi.mocked(db.insert);
const updateMock = vi.mocked(db.update);
const deleteMock = vi.mocked(db.delete);
const transactionMock = vi.mocked(db.transaction);

const FIRST_MONDAY = "2026-09-07";

const courseInput = {
  title: "高等数学",
  content: "场地:A101 教师:张三",
  weekday: 3,
  startTime: "08:00",
  endTime: "09:40",
  startWeek: 1,
  endWeek: 16,
  weekParity: "all" as const,
  firstWeekMonday: FIRST_MONDAY,
};

/** 合法规格 PDF 字节("%PDF-1.4...")的 data URL。 */
function pdfDataUrl(extra = "1.4 sample"): string {
  const bytes = new TextEncoder().encode(`%PDF-${extra}`);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:application/pdf;base64,${btoa(binary)}`;
}

/** 合成版面:表头 + 1-2 节时间 + 周一单门课程(高等数学 1-16 周)。 */
function validPages(): PdfTextPage[] {
  return [
    {
      items: [
        { text: "时间段", x: 0, y: 0 },
        { text: "节次", x: 45, y: 0 },
        { text: "星期一", x: 120, y: 0 },
        { text: "星期二", x: 200, y: 0 },
        { text: "星期三", x: 280, y: 0 },
        { text: "星期四", x: 360, y: 0 },
        { text: "星期五", x: 440, y: 0 },
        { text: "星期六", x: 520, y: 0 },
        { text: "星期日", x: 600, y: 0 },
        { text: "1", x: 45, y: 20 },
        { text: "09:00", x: 0, y: 18 },
        { text: "09:40", x: 0, y: 24 },
        { text: "2", x: 45, y: 40 },
        { text: "09:41", x: 0, y: 38 },
        { text: "10:20", x: 0, y: 44 },
        { text: "高等数学", x: 120, y: 20 },
        {
          text: "(1-2节)1-16周/校区:主校区/场地:A101/教师:张三",
          x: 120,
          y: 30,
        },
      ],
    },
  ];
}

const validDraft: TimetableCourseDraft = {
  title: "高等数学",
  content: "场地:A101 教师:张三",
  weekday: 1,
  startTime: "09:00",
  endTime: "10:20",
  startWeek: 1,
  endWeek: 16,
  weekParity: "all",
};

interface TxStub {
  valuesMock: ReturnType<typeof vi.fn>;
}

/** 桩定 db.transaction:回放回调并暴露 tx.insert(...).values 可观测 mock。 */
function stubTransaction(): TxStub {
  const valuesMock = vi.fn().mockResolvedValue(undefined);
  transactionMock.mockImplementation(async (callback: unknown) => {
    const tx = {
      insert: vi.fn(() => ({ values: valuesMock })),
    };
    return (callback as (tx: unknown) => Promise<unknown>)(tx);
  });
  return { valuesMock };
}

function stubUpdateReturning(rows: { id: string }[]): {
  setMock: ReturnType<typeof vi.fn>;
} {
  const returningMock = vi.fn().mockResolvedValue(rows);
  const setMock = vi.fn(() => ({
    where: () => ({ returning: returningMock }),
  }));
  updateMock.mockReturnValue({
    set: setMock,
  } as unknown as ReturnType<typeof db.update>);
  return { setMock };
}

function stubDeleteReturning(rows: { id: string }[]): void {
  const returningMock = vi.fn().mockResolvedValue(rows);
  deleteMock.mockReturnValue({
    where: () => ({ returning: returningMock }),
  } as unknown as ReturnType<typeof db.delete>);
}

beforeEach(() => {
  insertMock.mockReset();
  updateMock.mockReset();
  deleteMock.mockReset();
  transactionMock.mockReset();
  extractMock.mockReset();
});

describe("createTimetableCourse:单行 INSERT 整门规则", () => {
  it("写入 userId 与全部课程规则字段", async () => {
    const valuesMock = vi.fn().mockResolvedValue(undefined);
    insertMock.mockReturnValue({
      values: valuesMock,
    } as unknown as ReturnType<typeof db.insert>);

    await createTimetableCourse("user-1", courseInput);

    expect(valuesMock).toHaveBeenCalledWith({
      userId: "user-1",
      title: "高等数学",
      content: "场地:A101 教师:张三",
      weekday: 3,
      startTime: "08:00",
      endTime: "09:40",
      startWeek: 1,
      endWeek: 16,
      weekParity: "all",
      firstWeekMonday: FIRST_MONDAY,
    });
    expect(insertMock).toHaveBeenCalledWith(timetableCourse);
  });
});

describe("updateTimetableCourse:整门更新(仅事项/具体内容/时间范围)", () => {
  it("命中 → set 仅含可编辑字段与 updatedAt", async () => {
    const { setMock } = stubUpdateReturning([{ id: "course-1" }]);

    await updateTimetableCourse("user-1", "course-1", {
      title: "高数",
      content: null,
      startTime: "09:00",
      endTime: "10:40",
    });

    expect(setMock).toHaveBeenCalledWith({
      title: "高数",
      content: null,
      startTime: "09:00",
      endTime: "10:40",
      updatedAt: expect.any(Date),
    });
  });

  it("未命中/不属于该账号 → 抛 ApiError(NOT_FOUND)", async () => {
    stubUpdateReturning([]);

    await expect(
      updateTimetableCourse("user-1", "missing", {
        title: "高数",
        content: null,
        startTime: "09:00",
        endTime: "10:40",
      }),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
  });
});

describe("deleteTimetableCourse:整门删除", () => {
  it("命中 → 删除该课程规则行", async () => {
    stubDeleteReturning([{ id: "course-1" }]);

    await expect(
      deleteTimetableCourse("user-1", "course-1"),
    ).resolves.toBeUndefined();
    expect(deleteMock).toHaveBeenCalledWith(timetableCourse);
  });

  it("未命中/不属于该账号 → 抛 ApiError(NOT_FOUND)", async () => {
    stubDeleteReturning([]);

    await expect(
      deleteTimetableCourse("user-1", "missing"),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
  });
});

describe("importTimetableCoursesFromPdf:上传导入", () => {
  it("合法 PDF → 提取字节、规则解析、单事务批量写入(含 userId 与第 1 周周一),不去重", async () => {
    extractMock.mockResolvedValue(validPages());
    const { valuesMock } = stubTransaction();
    const dataUrl = pdfDataUrl();

    await importTimetableCoursesFromPdf("user-1", {
      firstWeekMonday: FIRST_MONDAY,
      dataUrl,
    });

    const decoded = extractMock.mock.calls[0][0] as Uint8Array;
    expect(new TextDecoder().decode(decoded)).toContain("%PDF-");
    expect(transactionMock).toHaveBeenCalledOnce();
    expect(valuesMock).toHaveBeenCalledWith([
      { ...validDraft, userId: "user-1", firstWeekMonday: FIRST_MONDAY },
    ]);

    // 再次上传同一份课表再插入一份(不去重,BR-05)
    await importTimetableCoursesFromPdf("user-1", {
      firstWeekMonday: FIRST_MONDAY,
      dataUrl,
    });
    expect(transactionMock).toHaveBeenCalledTimes(2);
    expect(valuesMock).toHaveBeenCalledTimes(2);
  });

  it("提取异常 → 整份不写,字段级无法识别错误定位 dataUrl", async () => {
    extractMock.mockRejectedValue(new Error("broken pdf"));
    stubTransaction();

    await expect(
      importTimetableCoursesFromPdf("user-1", {
        firstWeekMonday: FIRST_MONDAY,
        dataUrl: pdfDataUrl(),
      }),
    ).rejects.toMatchObject({
      code: API_ERROR.INVALID_INPUT,
      fieldErrors: { dataUrl: "calendar.error.pdfUnrecognized" },
    });
    expect(transactionMock).not.toHaveBeenCalled();
  });

  it("解析无法识别(非课表 PDF) → 整份不写,字段级错误", async () => {
    extractMock.mockResolvedValue([
      { items: [{ text: "不是课表", x: 0, y: 0 }] },
    ]);
    stubTransaction();

    await expect(
      importTimetableCoursesFromPdf("user-1", {
        firstWeekMonday: FIRST_MONDAY,
        dataUrl: pdfDataUrl(),
      }),
    ).rejects.toMatchObject({
      code: API_ERROR.INVALID_INPUT,
      fieldErrors: { dataUrl: "calendar.error.pdfUnrecognized" },
    });
    expect(transactionMock).not.toHaveBeenCalled();
  });

  it("解析出多门课程但任一草稿字段不合法 → 全部校验拦截、整份不写", async () => {
    const longTitle = "超".repeat(51);
    const pages = validPages();
    pages[0].items.push(
      { text: longTitle, x: 200, y: 20 },
      { text: "(1-2节)1-16周", x: 200, y: 30 },
    );
    extractMock.mockResolvedValue(pages);
    stubTransaction();

    await expect(
      importTimetableCoursesFromPdf("user-1", {
        firstWeekMonday: FIRST_MONDAY,
        dataUrl: pdfDataUrl(),
      }),
    ).rejects.toMatchObject({
      code: API_ERROR.INVALID_INPUT,
      fieldErrors: { dataUrl: "calendar.error.pdfUnrecognized" },
    });
    expect(transactionMock).not.toHaveBeenCalled();
  });
});
