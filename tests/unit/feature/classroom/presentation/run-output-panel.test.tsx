/**
 * 运行输出面板组件测试:全状态陈列——空闲不呈现、运行中、已完成(输出/
 * 报错分离)、已超时、已失败(原因)、截断标注、技术失败轻标记、语言不支
 * 持说明。状态经 props 注入,文案走 classroom 命名空间 i18n。
 */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import { RunOutputPanel } from "@/feature/classroom/presentation/components/run-output-panel";
import type { ClassroomRunView } from "@/feature/classroom/validation";
import classroomMessages from "@/share/locales/zh-CN/classroom.json";

afterEach(cleanup);

function runResult(overrides?: Partial<ClassroomRunView>): ClassroomRunView {
  return {
    runId: "r1",
    status: "completed",
    stdout: "1\n2",
    stderr: null,
    durationMs: 120,
    truncated: false,
    message: null,
    ...overrides,
  };
}

function renderPanel(overrides?: {
  status?: "idle" | "running" | ClassroomRunView["status"];
  result?: ClassroomRunView | null;
  runError?: boolean;
  runNotice?: "unsupported" | null;
}) {
  const props = {
    status: "idle" as const,
    result: null,
    runError: false,
    runNotice: null,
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

describe("RunOutputPanel 运行输出面板", () => {
  it("空闲且无结果无标记:不呈现面板", () => {
    renderPanel();

    expect(screen.queryByTestId("run-output-panel")).toBeNull();
  });

  it("运行中:面板在场且文案为运行中", () => {
    renderPanel({ status: "running" });

    expect(screen.getByTestId("run-output-panel").textContent).toContain(
      "运行中",
    );
  });

  it("已完成:输出与报错分离呈现(输出区与报错区各自锚点)", () => {
    renderPanel({
      status: "completed",
      result: runResult({ stderr: "Traceback ..." }),
    });

    expect(screen.getByTestId("run-stdout").textContent).toBe("1\n2");
    expect(screen.getByTestId("run-stderr").textContent).toBe("Traceback ...");
  });

  it("已超时:超时提示在场(含 10 秒口径)且输出区不呈现", () => {
    renderPanel({
      status: "timeout",
      result: runResult({
        status: "timeout",
        stdout: null,
        durationMs: 10_000,
      }),
    });

    expect(screen.getByTestId("run-status-message").textContent).toBe(
      "运行超时(超过 10 秒),已自动终止",
    );
    expect(screen.queryByTestId("run-stdout")).toBeNull();
  });

  it("已超时:墙钟兜底路径按实际耗时插值秒数", () => {
    renderPanel({
      status: "timeout",
      result: runResult({
        status: "timeout",
        stdout: null,
        durationMs: 60_000,
      }),
    });

    expect(screen.getByTestId("run-status-message").textContent).toBe(
      "运行超时(超过 60 秒),已自动终止",
    );
  });

  it("已失败:失败原因在场", () => {
    renderPanel({
      status: "failed",
      result: runResult({ status: "failed", message: "service_unavailable" }),
    });

    expect(screen.getByTestId("run-status-message").textContent).toBe(
      "运行失败:service_unavailable",
    );
  });

  it("截断标注:输出超限呈现截断说明", () => {
    renderPanel({
      status: "completed",
      result: runResult({ truncated: true }),
    });

    expect(screen.getByTestId("run-truncated").textContent).toBe(
      "输出超过 64KB,已截断",
    );
  });

  it("技术失败轻标记:呈现重试提示(无结果载体)", () => {
    renderPanel({ runError: true });

    expect(screen.getByTestId("run-error-marker").textContent).toBe(
      "运行失败,请重试",
    );
  });

  it("语言不支持说明:呈现说明提示", () => {
    renderPanel({ runNotice: "unsupported" });

    expect(screen.getByTestId("run-notice").textContent).toBe(
      "当前语言不支持运行",
    );
  });
});
