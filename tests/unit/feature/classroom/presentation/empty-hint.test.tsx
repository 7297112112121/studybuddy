/**
 * 空态引导组件测试:草稿记录不存在时的引导文案在场(编辑器直开+引导
 * 文案形态,无点击门槛);文案走 classroom 命名空间 i18n。
 */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import { DraftEmptyHint } from "@/feature/classroom/presentation/components/draft-empty-hint";
import classroomMessages from "@/share/locales/zh-CN/classroom.json";

afterEach(cleanup);

function renderHint() {
  render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ classroom: classroomMessages }}
    >
      <DraftEmptyHint />
    </NextIntlClientProvider>,
  );
}

describe("DraftEmptyHint 空态引导", () => {
  it("引导文案在场且带空态语义 testid", () => {
    renderHint();

    const hint = screen.getByTestId("draft-empty-hint");
    expect(hint.textContent).toBe(
      "写下你的第一行代码,保存后在任何设备都能继续",
    );
  });

  it("空态引导不是点击门槛(无按钮/无拦截层)", () => {
    renderHint();

    expect(screen.queryByRole("button")).toBeNull();
  });
});
