/**
 * AI 功能全局侧栏占位测试(src/app/(app)/_shell/AiRail.tsx):侧栏区域
 * 在场(testid)与占位文案(AI 伙伴);纯展示件,无路由/会话桩接。
 */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import AiRail from "@/app/(app)/_shell/AiRail";
import shellMessages from "@/locales/zh-CN/shell.json";

afterEach(cleanup);

describe("AiRail 全局侧栏占位", () => {
  it("侧栏区域与占位文案在场", () => {
    render(
      <NextIntlClientProvider locale="zh-CN" messages={{ shell: shellMessages }}>
        <AiRail />
      </NextIntlClientProvider>,
    );

    expect(screen.getByTestId("ai-rail")).toBeDefined();
    expect(screen.getByText("AI 伙伴")).toBeDefined();
  });
});
