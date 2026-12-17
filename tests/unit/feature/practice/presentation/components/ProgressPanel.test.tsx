/**
 * 进度统计面板单测:总数与已答/已跳过分开计数呈现(跳过不算已答,BR-10)。
 */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import ProgressPanel from "@/feature/practice/presentation/components/ProgressPanel";
import practiceMessages from "@/share/locales/zh-CN/practice.json";

afterEach(cleanup);

function renderPanel(
  answeredCount: number,
  skippedCount: number,
  total: number,
) {
  return render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ practice: practiceMessages }}
    >
      <ProgressPanel
        answeredCount={answeredCount}
        skippedCount={skippedCount}
        total={total}
      />
    </NextIntlClientProvider>,
  );
}

describe("ProgressPanel 统计", () => {
  it("呈现总数/已答/已跳过三计数", () => {
    renderPanel(2, 1, 5);
    expect(screen.getByTestId("practice-progress-panel").textContent).toContain(
      "共 5 题",
    );
    expect(screen.getByTestId("practice-progress-panel").textContent).toContain(
      "已答 2",
    );
    expect(screen.getByTestId("practice-progress-panel").textContent).toContain(
      "已跳过 1",
    );
  });

  it("零计数:空轮呈现 0/0", () => {
    renderPanel(0, 0, 3);
    expect(screen.getByTestId("practice-progress-panel").textContent).toContain(
      "已答 0 · 已跳过 0",
    );
  });
});
