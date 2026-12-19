/**
 * EntryForm 组件测试（AXY-22 Task 5，design「UI 与组件」节）。
 *
 * 覆盖 tasks.md Task 5「失败测试」行：E-01/E-03 即地呈现且不调 action、
 * 开始留空结束禁用、不带时间提交形态、编辑预填、isPending 防重复、
 * SAVE_FAILED/UNAUTHORIZED/NOT_FOUND 分流、成功复位 + onSaved。
 * 编排 mock 在 store 边界(单元测试纪律:分层 mock 边界,链经
 * useCalendarStore.getState 调编排),不触 DB;文案以真实 calendar.json
 * 经 NextIntlClientProvider 渲染。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import EntryForm from "@/feature/calendar/presentation/components/EntryForm";
import calendarMessages from "@/share/locales/zh-CN/calendar.json";

const routerMock = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
}));
const { createEntryActionMock, updateEntryActionMock } = vi.hoisted(() => ({
  createEntryActionMock: vi.fn(),
  updateEntryActionMock: vi.fn(),
}));
const resyncMock = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
}));
vi.mock("@/feature/calendar/presentation/store", () => ({
  useCalendarStore: {
    getState: () => ({
      createEntry: createEntryActionMock,
      updateEntry: updateEntryActionMock,
      deleteEntry: vi.fn(),
      resync: resyncMock,
    }),
  },
}));

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
});

function renderForm(
  props: Partial<React.ComponentProps<typeof EntryForm>> = {},
) {
  return render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ calendar: calendarMessages }}
    >
      <EntryForm date={props.date ?? "2026-11-17"} {...props} />
    </NextIntlClientProvider>,
  );
}

function fillTitle(value: string): void {
  fireEvent.change(screen.getByLabelText("事项"), { target: { value } });
}
function fillStart(value: string): void {
  fireEvent.change(screen.getByLabelText("开始时间"), { target: { value } });
}
function fillEnd(value: string): void {
  fireEvent.change(screen.getByLabelText("结束时间"), { target: { value } });
}
function fillContent(value: string): void {
  fireEvent.change(screen.getByLabelText("具体内容"), {
    target: { value },
  });
}
function submit(): void {
  fireEvent.click(screen.getByRole("button", { name: "添加" }));
}
/** 切换「启用时间范围」开关(AXY-34:开关门控时间输入)。 */
function toggleTimeRange(on: boolean): void {
  const toggle = screen.getByRole("switch", { name: "启用时间范围" });
  if ((toggle as HTMLButtonElement).dataset.state === "checked") {
    if (!on) fireEvent.click(toggle);
  } else if (on) {
    fireEvent.click(toggle);
  }
}

describe("EntryForm（tests/calendar/components/EntryForm）", () => {
  it("① 事项留空提交 → E-01 渲染于字段下方且 createEntryAction 未被调", async () => {
    renderForm();
    submit();

    expect(await screen.findByText("请填写事项内容")).toBeTruthy();
    expect(createEntryActionMock).not.toHaveBeenCalled();
  });

  it("② 开关开启后开始 14:00 + 结束 14:00 → E-03 渲染于结束字段下方且不提交", async () => {
    renderForm();
    toggleTimeRange(true);
    fillTitle("高数复习");
    fillStart("2026-11-17T14:00");
    fillEnd("2026-11-17T14:00");
    submit();

    expect(await screen.findByText("结束时间需晚于开始时间")).toBeTruthy();
    expect(createEntryActionMock).not.toHaveBeenCalled();
  });

  it("③' 槽位预填:initialStartTime/initialEndTime 双初值(起点+默认 1 小时),开关初始开、时间控件可输", () => {
    renderForm({
      initialStartTime: "2026-11-17T15:00",
      initialEndTime: "2026-11-17T16:00",
    });
    expect(
      (
        screen.getByRole("switch", {
          name: "启用时间范围",
        }) as HTMLButtonElement
      ).dataset.state,
    ).toBe("checked");
    expect((screen.getByLabelText("开始时间") as HTMLInputElement).value).toBe(
      "2026-11-17T15:00",
    );
    const end = screen.getByLabelText("结束时间") as HTMLInputElement;
    expect(end.value).toBe("2026-11-17T16:00");
    expect(end.disabled).toBe(false);
  });

  it("④ 开关开启但结束空提交 → BR-09 拦截「请填写结束时间」,action 未被调", async () => {
    createEntryActionMock.mockResolvedValue({ ok: true });
    renderForm();
    toggleTimeRange(true);
    fillTitle("晨读");
    fillStart("2026-11-17T14:00");
    submit();

    expect(await screen.findByText("请填写结束时间")).toBeTruthy();
    expect(createEntryActionMock).not.toHaveBeenCalled();
  });

  it("④' 仅填文本提交 → action 以双 null 时间形态被调", async () => {
    createEntryActionMock.mockResolvedValue({ ok: true });
    renderForm();
    fillTitle("交英语作业");
    submit();

    await waitFor(() => expect(createEntryActionMock).toHaveBeenCalledOnce());
    expect(createEntryActionMock).toHaveBeenCalledWith({
      date: "2026-11-17",
      title: "交英语作业",
      content: null,
      startTime: null,
      endTime: null,
    });
  });

  it("④'' 填写具体内容提交 → action 以 content 形态被调(纯文本直存)", async () => {
    createEntryActionMock.mockResolvedValue({ ok: true });
    renderForm();
    fillTitle("晨读");
    fillContent("第三章第二节,重点看例题");
    submit();

    await waitFor(() => expect(createEntryActionMock).toHaveBeenCalledOnce());
    expect(createEntryActionMock).toHaveBeenCalledWith({
      date: "2026-11-17",
      title: "晨读",
      content: "第三章第二节,重点看例题",
      startTime: null,
      endTime: null,
    });
  });

  it("⑤ 编辑模式：entry 预填（含所属日期控件），提交调 updateEntryAction", async () => {
    updateEntryActionMock.mockResolvedValue({ ok: true });
    renderForm({
      entry: {
        id: "e1",
        date: "2026-11-16",
        title: "旧标题",
        content: "旧内容",
        startTime: "2026-11-16T10:00",
        endTime: "2026-11-16T11:00",
      },
    });

    const title = screen.getByLabelText("事项") as HTMLInputElement;
    const dateInput = screen.getByLabelText("所属日期") as HTMLInputElement;
    expect(title.value).toBe("旧标题");
    expect(dateInput.value).toBe("2026-11-16");
    expect(
      (screen.getByLabelText("具体内容") as HTMLTextAreaElement).value,
    ).toBe("旧内容");
    expect((screen.getByLabelText("开始时间") as HTMLInputElement).value).toBe(
      "2026-11-16T10:00",
    );

    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    await waitFor(() => expect(updateEntryActionMock).toHaveBeenCalledOnce());
    expect(updateEntryActionMock).toHaveBeenCalledWith("e1", {
      date: "2026-11-16",
      title: "旧标题",
      content: "旧内容",
      startTime: "2026-11-16T10:00",
      endTime: "2026-11-16T11:00",
    });
  });

  it("⑥ isPending：action 挂起期间按钮 disabled，二次点击不重复调用", async () => {
    createEntryActionMock.mockReturnValue(new Promise(() => {})); // 永挂起
    renderForm();
    fillTitle("高数复习");
    submit();
    const button = screen.getByRole("button", {
      name: "添加",
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);

    submit(); // 提交中重复点击
    expect(createEntryActionMock).toHaveBeenCalledOnce();
  });

  it("⑦ SAVE_FAILED → 表单提示区「保存失败,请重试」且不抛", async () => {
    createEntryActionMock.mockResolvedValue({
      ok: false,
      error: "SAVE_FAILED",
    });
    renderForm();
    fillTitle("高数复习");
    submit();

    expect(await screen.findByText("保存失败,请重试")).toBeTruthy();
  });

  it("⑧ UNAUTHORIZED → router.replace('/login')", async () => {
    createEntryActionMock.mockResolvedValue({
      ok: false,
      error: "UNAUTHORIZED",
    });
    renderForm();
    fillTitle("高数复习");
    submit();

    await waitFor(() =>
      expect(routerMock.replace).toHaveBeenCalledWith("/login"),
    );
  });

  it("⑨ NOT_FOUND → store 按当前读域静默重取(resync)", async () => {
    createEntryActionMock.mockResolvedValue({ ok: false, error: "NOT_FOUND" });
    renderForm();
    fillTitle("高数复习");
    submit();

    await waitFor(() => expect(resyncMock).toHaveBeenCalledOnce());
  });

  it("⑩ 成功 → onSaved 回调一次且表单复位", async () => {
    createEntryActionMock.mockResolvedValue({ ok: true });
    const onSaved = vi.fn();
    renderForm({ onSaved });
    toggleTimeRange(true);
    fillTitle("高数复习");
    fillStart("2026-11-17T14:00");
    fillEnd("2026-11-17T15:30");
    submit();

    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    const title = screen.getByLabelText("事项") as HTMLInputElement;
    expect(title.value).toBe("");
  });

  it("⑪ 校验失败修正后错误即时消除（重跑 safeParse）", async () => {
    renderForm();
    toggleTimeRange(true);
    fillStart("2026-11-17T14:00");
    fillEnd("2026-11-17T14:00");
    fillTitle("高数复习");
    submit();
    expect(await screen.findByText("结束时间需晚于开始时间")).toBeTruthy();

    fillEnd("2026-11-17T15:30");
    expect(screen.queryByText("结束时间需晚于开始时间")).toBeNull();
  });
});

// —— Task 6:showDateField(AXY-23 tasks.md Task 6「失败测试」行) ——

describe("EntryForm showDateField(AXY-23)", () => {
  const editEntry = {
    id: "e1",
    date: "2026-11-16",
    title: "旧标题",
    content: null,
    startTime: "2026-11-16T10:00",
    endTime: "2026-11-16T11:00",
  };

  it("showDateField=false 编辑模式:不渲染所属日期控件,提交日期锁定 entry.date", async () => {
    updateEntryActionMock.mockResolvedValue({ ok: true });
    renderForm({ entry: editEntry, showDateField: false });

    expect(screen.queryByLabelText("所属日期")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    await waitFor(() => expect(updateEntryActionMock).toHaveBeenCalledOnce());
    expect(updateEntryActionMock).toHaveBeenCalledWith("e1", {
      date: "2026-11-16",
      title: "旧标题",
      content: null,
      startTime: "2026-11-16T10:00",
      endTime: "2026-11-16T11:00",
    });
  });

  it("默认(不传 showDateField)编辑模式:所属日期控件在场(现状不变)", () => {
    renderForm({ entry: editEntry });
    expect(screen.getByLabelText("所属日期")).toBeTruthy();
  });
});

// —— AXY-34:启用时间范围开关(S1/S2/S3/S5/S7/S8/S10,BR-01/BR-08/BR-09) ——

describe("EntryForm 启用时间范围(AXY-34)", () => {
  it("① 新建无预填:开关默认关,时间控件禁用且空;仅填标题提交 → action 双 null(S1/AC-1/AC-2)", async () => {
    createEntryActionMock.mockResolvedValue({ ok: true });
    renderForm();

    const toggle = screen.getByRole("switch", {
      name: "启用时间范围",
    }) as HTMLButtonElement;
    expect(toggle.dataset.state).not.toBe("checked");
    const start = screen.getByLabelText("开始时间") as HTMLInputElement;
    const end = screen.getByLabelText("结束时间") as HTMLInputElement;
    expect(start.disabled).toBe(true);
    expect(end.disabled).toBe(true);
    expect(start.value).toBe("");
    expect(end.value).toBe("");

    fillTitle("交英语作业");
    submit();
    await waitFor(() => expect(createEntryActionMock).toHaveBeenCalledOnce());
    expect(createEntryActionMock).toHaveBeenCalledWith({
      date: "2026-11-17",
      title: "交英语作业",
      content: null,
      startTime: null,
      endTime: null,
    });
  });

  it("② 关→开:开始控件启用为空、结束随既有规则保持禁用;开→关:时间控件禁用且清空(S10/BR-01)", () => {
    renderForm({
      initialStartTime: "2026-11-17T15:00",
      initialEndTime: "2026-11-17T16:00",
    });
    const start = screen.getByLabelText("开始时间") as HTMLInputElement;
    const end = screen.getByLabelText("结束时间") as HTMLInputElement;
    expect(start.value).toBe("2026-11-17T15:00");

    toggleTimeRange(false);
    expect(start.disabled).toBe(true);
    expect(end.disabled).toBe(true);
    expect(start.value).toBe("");
    expect(end.value).toBe("");

    toggleTimeRange(true);
    expect(start.disabled).toBe(false);
    // 开始留空时结束禁用(既有规则未变),填开始后恢复可输
    expect(end.disabled).toBe(true);
    expect(start.value).toBe("");
    expect(end.value).toBe("");
  });

  it("③ 编辑 entry 有时间 → 开关初始开;entry 无时间 → 开关初始关(BR-08/S7/S8)", () => {
    const timed = {
      id: "e1",
      date: "2026-11-16",
      title: "旧标题",
      content: null,
      startTime: "2026-11-16T10:00",
      endTime: "2026-11-16T11:00",
    };
    const { unmount } = renderForm({ entry: timed, showDateField: false });
    expect(
      (
        screen.getByRole("switch", {
          name: "启用时间范围",
        }) as HTMLButtonElement
      ).dataset.state,
    ).toBe("checked");
    unmount();

    renderForm({
      entry: { ...timed, startTime: null, endTime: null },
      showDateField: false,
    });
    expect(
      (
        screen.getByRole("switch", {
          name: "启用时间范围",
        }) as HTMLButtonElement
      ).dataset.state,
    ).not.toBe("checked");
  });

  it("④ 开关开启缺开始提交 → 「请填写开始时间」且 action 未被调(S3/BR-09)", async () => {
    createEntryActionMock.mockResolvedValue({ ok: true });
    renderForm();
    toggleTimeRange(true);
    fillTitle("晨读");
    fillEnd("2026-11-17T15:00");
    submit();

    expect(await screen.findByText("请填写开始时间")).toBeTruthy();
    expect(createEntryActionMock).not.toHaveBeenCalled();
  });

  it("⑤ 开关开启双填齐提交 → action 以完整区间形态被调(S2)", async () => {
    createEntryActionMock.mockResolvedValue({ ok: true });
    renderForm();
    toggleTimeRange(true);
    fillTitle("组会");
    fillStart("2026-11-17T14:00");
    fillEnd("2026-11-17T15:30");
    submit();

    await waitFor(() => expect(createEntryActionMock).toHaveBeenCalledOnce());
    expect(createEntryActionMock).toHaveBeenCalledWith({
      date: "2026-11-17",
      title: "组会",
      content: null,
      startTime: "2026-11-17T14:00",
      endTime: "2026-11-17T15:30",
    });
  });
  it("⑥ AXY-52:跨日条目提交 → action date 归一为开始日期(2026-12-20)", async () => {
    createEntryActionMock.mockResolvedValue({ ok: true });
    renderForm({ date: "2026-11-17" });
    toggleTimeRange(true);
    fillTitle("跨日复习");
    fillStart("2026-12-20T09:00");
    fillEnd("2026-12-22T18:00");
    submit();

    await waitFor(() => expect(createEntryActionMock).toHaveBeenCalledOnce());
    expect(createEntryActionMock).toHaveBeenCalledWith({
      date: "2026-12-20",
      title: "跨日复习",
      content: null,
      startTime: "2026-12-20T09:00",
      endTime: "2026-12-22T18:00",
    });
  });
});
