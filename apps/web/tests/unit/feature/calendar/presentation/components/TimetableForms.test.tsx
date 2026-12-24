/**
 * 课表 UI 交互测试(AXY-63 场景 T-27~T-33):
 * 新建弹窗分类栏默认普通日程/切课表;手动录入提交与校验拦截;PDF 上传
 * 成功关闭与识别失败就地提示;课程编辑整门保存;课程删除确认提示全部周次
 * 并整门删除(弹窗编辑态与今日安排行)。
 * 编排 mock 在 store 边界;文案用真实 calendar.json。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import { API_ERROR } from "@/config/error";
import WeekEntryDialog from "@/feature/calendar/presentation/components/WeekEntryDialog";
import EntryRow from "@/feature/calendar/presentation/components/EntryRow";
import calendarMessages from "@/share/locales/zh-CN/calendar.json";
import type { TimetableOccurrenceView } from "@/feature/calendar/validation";

const storeMocks = vi.hoisted(() => ({
  createTimetableCourse: vi.fn(),
  importTimetablePdf: vi.fn(),
  updateTimetableCourse: vi.fn(),
  deleteTimetableCourse: vi.fn(),
  resync: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/feature/calendar/presentation/store", () => ({
  useCalendarStore: {
    getState: () => storeMocks,
  },
}));

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
});

const occurrence: TimetableOccurrenceView = {
  id: "c1:2026-09-09",
  courseId: "c1",
  date: "2026-09-09",
  title: "高等数学",
  content: "场地:A101 教师:张三",
  startTime: "2026-09-09T08:00",
  endTime: "2026-09-09T09:40",
};

function renderDialog(
  state: Parameters<typeof WeekEntryDialog>[0]["state"],
  onClose = vi.fn(),
) {
  return render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ calendar: calendarMessages }}
    >
      <WeekEntryDialog state={state} onClose={onClose} />
    </NextIntlClientProvider>,
  );
}

function renderRow(entry: TimetableOccurrenceView, referenceDate?: string) {
  return render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ calendar: calendarMessages }}
    >
      <EntryRow entry={entry} referenceDate={referenceDate} />
    </NextIntlClientProvider>,
  );
}

const createState = {
  mode: "create" as const,
  date: "2026-09-09",
  prefillStart: "",
  prefillEnd: "",
};

describe("新建弹窗分类栏与课表创建", () => {
  it("默认选中普通日程;切到课表显示两种创建方式与第 1 周周一;手动填写保存成功关闭弹窗", async () => {
    storeMocks.createTimetableCourse.mockResolvedValue({ ok: true });
    const onClose = vi.fn();
    renderDialog(createState, onClose);

    // 默认普通日程表单在场(分类与方式并存)
    expect(screen.getByLabelText("事项")).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "课表" }));
    fireEvent.click(screen.getByRole("tab", { name: "课表" }));
    expect(screen.getByRole("tab", { name: "上传 PDF 课表" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "手动输入" })).toBeTruthy();

    fireEvent.mouseDown(screen.getByRole("tab", { name: "手动输入" }));
    fireEvent.click(screen.getByRole("tab", { name: "手动输入" }));
    fireEvent.change(screen.getByLabelText("课程名"), {
      target: { value: "高等数学" },
    });
    fireEvent.change(screen.getByLabelText("地点/老师"), {
      target: { value: "场地:A101 教师:张三" },
    });
    fireEvent.change(screen.getByLabelText("上课日"), {
      target: { value: "3" },
    });
    fireEvent.change(screen.getByLabelText("开始时间"), {
      target: { value: "08:00" },
    });
    fireEvent.change(screen.getByLabelText("结束时间"), {
      target: { value: "09:40" },
    });
    fireEvent.change(screen.getByLabelText("开始周"), {
      target: { value: "1" },
    });
    fireEvent.change(screen.getByLabelText("结束周"), {
      target: { value: "16" },
    });
    fireEvent.change(screen.getByLabelText("第 1 周周一"), {
      target: { value: "2026-09-07" },
    });
    fireEvent.click(screen.getByRole("button", { name: "添加课程" }));

    await waitFor(() =>
      expect(storeMocks.createTimetableCourse).toHaveBeenCalledWith({
        title: "高等数学",
        content: "场地:A101 教师:张三",
        weekday: 3,
        startTime: "08:00",
        endTime: "09:40",
        startWeek: 1,
        endWeek: 16,
        weekParity: "all",
        firstWeekMonday: "2026-09-07",
      }),
    );
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("手动输入非法(结束不晚于开始/起止周颠倒/第 1 周周一未选) → 就地字段提示且不发请求", async () => {
    renderDialog(createState);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "课表" }));
    fireEvent.click(screen.getByRole("tab", { name: "课表" }));
    fireEvent.mouseDown(screen.getByRole("tab", { name: "手动输入" }));
    fireEvent.click(screen.getByRole("tab", { name: "手动输入" }));

    fireEvent.change(screen.getByLabelText("课程名"), {
      target: { value: "高等数学" },
    });
    fireEvent.change(screen.getByLabelText("上课日"), {
      target: { value: "3" },
    });
    fireEvent.change(screen.getByLabelText("开始时间"), {
      target: { value: "09:40" },
    });
    fireEvent.change(screen.getByLabelText("结束时间"), {
      target: { value: "08:00" },
    });
    fireEvent.change(screen.getByLabelText("开始周"), {
      target: { value: "10" },
    });
    fireEvent.change(screen.getByLabelText("结束周"), {
      target: { value: "2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "添加课程" }));

    expect(await screen.findByText("结束时间需晚于开始时间")).toBeTruthy();
    expect(await screen.findByText("结束周不能早于开始周")).toBeTruthy();
    expect(
      await screen.findByText("第 1 周周一不合法（需为周一）"),
    ).toBeTruthy();
    expect(storeMocks.createTimetableCourse).not.toHaveBeenCalled();
  });

  it("手动输入提交中再次点击 → 防重复提交只发一次请求", async () => {
    let resolveRequest!: (value: { ok: true }) => void;
    storeMocks.createTimetableCourse.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }),
    );
    renderDialog(createState);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "课表" }));
    fireEvent.click(screen.getByRole("tab", { name: "课表" }));
    fireEvent.mouseDown(screen.getByRole("tab", { name: "手动输入" }));
    fireEvent.click(screen.getByRole("tab", { name: "手动输入" }));
    fireEvent.change(screen.getByLabelText("课程名"), {
      target: { value: "高等数学" },
    });
    fireEvent.change(screen.getByLabelText("上课日"), {
      target: { value: "3" },
    });
    fireEvent.change(screen.getByLabelText("开始时间"), {
      target: { value: "08:00" },
    });
    fireEvent.change(screen.getByLabelText("结束时间"), {
      target: { value: "09:40" },
    });
    fireEvent.change(screen.getByLabelText("开始周"), {
      target: { value: "1" },
    });
    fireEvent.change(screen.getByLabelText("结束周"), {
      target: { value: "16" },
    });
    fireEvent.change(screen.getByLabelText("第 1 周周一"), {
      target: { value: "2026-09-07" },
    });
    const submit = screen.getByRole("button", { name: "添加课程" });
    fireEvent.click(submit);
    fireEvent.click(submit);

    await waitFor(() =>
      expect(storeMocks.createTimetableCourse).toHaveBeenCalledOnce(),
    );
    resolveRequest({ ok: true });
  });

  it("PDF 上传:选择文件+第 1 周周一提交成功 → 调 importTimetablePdf 并关闭弹窗", async () => {
    storeMocks.importTimetablePdf.mockResolvedValue({ ok: true });
    const onClose = vi.fn();
    renderDialog(createState, onClose);

    fireEvent.mouseDown(screen.getByRole("tab", { name: "课表" }));
    fireEvent.click(screen.getByRole("tab", { name: "课表" }));
    fireEvent.change(screen.getByLabelText("第 1 周周一"), {
      target: { value: "2026-09-07" },
    });
    const file = new File(["%PDF-1.4"], "课表.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(screen.getByLabelText("PDF 课表文件"), {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByRole("button", { name: "上传并生成" }));

    await waitFor(() =>
      expect(storeMocks.importTimetablePdf).toHaveBeenCalledWith(
        expect.objectContaining({
          firstWeekMonday: "2026-09-07",
          dataUrl: expect.stringMatching(/^data:application\/pdf;base64,/),
        }),
      ),
    );
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("PDF 无法识别 → 弹窗保持打开并就地提示,可重选文件", async () => {
    storeMocks.importTimetablePdf.mockResolvedValue({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { dataUrl: "calendar.error.pdfUnrecognized" },
    });
    const onClose = vi.fn();
    renderDialog(createState, onClose);

    fireEvent.mouseDown(screen.getByRole("tab", { name: "课表" }));
    fireEvent.click(screen.getByRole("tab", { name: "课表" }));
    fireEvent.change(screen.getByLabelText("第 1 周周一"), {
      target: { value: "2026-09-07" },
    });
    const file = new File(["not a pdf"], "坏文件.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(screen.getByLabelText("PDF 课表文件"), {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByRole("button", { name: "上传并生成" }));

    expect(
      await screen.findByText(
        "无法识别课表 PDF，请确认文件为教务系统导出的课表",
      ),
    ).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("课程日程编辑与删除(整门生效)", () => {
  it("编辑课程:沿用事项/具体内容/时间范围预填(周几/周次不在场),保存整门更新", async () => {
    storeMocks.updateTimetableCourse.mockResolvedValue({ ok: true });
    const onClose = vi.fn();
    renderDialog({ mode: "edit", entry: occurrence }, onClose);

    expect((screen.getByLabelText("事项") as HTMLInputElement).value).toBe(
      "高等数学",
    );
    expect(
      (screen.getByLabelText("具体内容") as HTMLTextAreaElement).value,
    ).toBe("场地:A101 教师:张三");
    expect((screen.getByLabelText("开始时间") as HTMLInputElement).value).toBe(
      "08:00",
    );
    expect((screen.getByLabelText("结束时间") as HTMLInputElement).value).toBe(
      "09:40",
    );
    expect(screen.queryByLabelText("上课日")).toBeNull();
    expect(screen.queryByLabelText("开始周")).toBeNull();

    fireEvent.change(screen.getByLabelText("事项"), {
      target: { value: "高数" },
    });
    fireEvent.change(screen.getByLabelText("结束时间"), {
      target: { value: "10:40" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(storeMocks.updateTimetableCourse).toHaveBeenCalledWith("c1", {
        title: "高数",
        content: "场地:A101 教师:张三",
        startTime: "08:00",
        endTime: "10:40",
      }),
    );
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("课程编辑态删除:确认层提示删除全部周次,确认后整门删除并关闭", async () => {
    storeMocks.deleteTimetableCourse.mockResolvedValue({ ok: true });
    const onClose = vi.fn();
    renderDialog({ mode: "edit", entry: occurrence }, onClose);

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    const alert = await screen.findByRole("alertdialog");
    expect(
      within(alert).getByText("该课程的全部周次日程都将被删除"),
    ).toBeTruthy();
    fireEvent.click(within(alert).getByRole("button", { name: "删除" }));

    await waitFor(() =>
      expect(storeMocks.deleteTimetableCourse).toHaveBeenCalledWith("c1"),
    );
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("今日安排行内课程删除:确认层提示全部周次,确认后整门删除", async () => {
    storeMocks.deleteTimetableCourse.mockResolvedValue({ ok: true });
    renderRow(occurrence, "2026-09-09");

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    const alert = await screen.findByRole("alertdialog");
    expect(
      within(alert).getByText("该课程的全部周次日程都将被删除"),
    ).toBeTruthy();
    fireEvent.click(within(alert).getByRole("button", { name: "删除" }));

    await waitFor(() =>
      expect(storeMocks.deleteTimetableCourse).toHaveBeenCalledWith("c1"),
    );
  });
});
