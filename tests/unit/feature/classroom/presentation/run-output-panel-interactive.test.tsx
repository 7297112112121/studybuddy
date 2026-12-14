/**
 * 运行输出面板交互态组件测试:交错呈现条目(输入回显前缀与程序输出可区
 * 分)、等待提示启停、输入入口启停与提交回调。状态经 props 注入,文案走
 * classroom 命名空间 i18n。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import { RunOutputPanel } from "@/feature/classroom/presentation/components/run-output-panel";
import type {
  ClassroomRunView,
  ClassroomTranscriptItem,
} from "@/feature/classroom/validation";
import classroomMessages from "@/share/locales/zh-CN/classroom.json";

afterEach(cleanup);

function transcriptItem(
  kind: ClassroomTranscriptItem["kind"],
  text: string,
): ClassroomTranscriptItem {
  return { kind, text };
}

function renderInteractivePanel(overrides?: {
  status?: "idle" | "running" | "awaiting" | ClassroomRunView["status"];
  transcript?: ClassroomTranscriptItem[];
  awaitingHint?: boolean;
  inputEnabled?: boolean;
  onSubmitInput?: (text: string) => void;
}) {
  const props = {
    status: ("running" as const) as
      | "idle"
      | "running"
      | "awaiting"
      | ClassroomRunView["status"],
    result: null,
    runError: false,
    runNotice: null,
    transcript: [] as ClassroomTranscriptItem[],
    awaitingHint: false,
    inputEnabled: false,
    onSubmitInput: vi.fn(),
    ...overrides,
  };
  render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ classroom: classroomMessages }}
    >
      <RunOutputPanel {...props} />
    </NextIntlClientProvider>,
  );
  return props;
}

describe("RunOutputPanel 交互态", () => {
  it("交错呈现:输入回显条目带前缀标记,与程序输出条目锚点分离(可区分)", () => {
    renderInteractivePanel({
      transcript: [
        transcriptItem("input", "5"),
        transcriptItem("output", "10"),
      ],
    });

    const inputItem = screen.getByTestId("transcript-input");
    const outputItem = screen.getByTestId("transcript-output");
    expect(inputItem.textContent).toContain("5");
    expect(inputItem.textContent).toContain(">");
    expect(outputItem.textContent).toBe("10");
    expect(inputItem).not.toBe(outputItem);
  });

  it("等待提示在场:awaiting 态呈现等待输入提示文案", () => {
    renderInteractivePanel({ status: "awaiting", awaitingHint: true });

    expect(screen.getByTestId("run-awaiting-hint").textContent).toContain(
      "输入",
    );
  });

  it("等待提示不在场:执行中且无提示标记时不呈现等待文案", () => {
    renderInteractivePanel({ status: "running", awaitingHint: false });

    expect(screen.queryByTestId("run-awaiting-hint")).toBeNull();
  });

  it("程序已结束:输入入口不呈可输入状态", () => {
    renderInteractivePanel({ status: "completed", inputEnabled: false });

    expect(
      screen.queryByTestId("run-interactive-input") ??
        screen.queryByRole("textbox"),
    ).toBeNull();
  });

  it("运行阶段输入入口可用:提交按钮带回输入值", () => {
    const onSubmitInput = vi.fn();
    renderInteractivePanel({
      status: "awaiting",
      inputEnabled: true,
      onSubmitInput,
    });

    fireEvent.change(screen.getByTestId("run-interactive-input"), {
      target: { value: "5" },
    });
    fireEvent.click(screen.getByTestId("run-interactive-submit"));

    expect(onSubmitInput).toHaveBeenCalledWith("5");
  });
});
