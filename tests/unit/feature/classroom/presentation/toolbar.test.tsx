/**
 * 草稿工具条组件测试:四语言选择器、保存按钮、saving 禁用态、轻量错误
 * 标记(ARIA role=alert 契约,无弹窗)。store 经 props 注入,文案走
 * classroom 命名空间 i18n(组件测试 mock 边界:不 mock props 契约)。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import { DraftToolbar } from "@/feature/classroom/presentation/components/draft-toolbar";
import classroomMessages from "@/share/locales/zh-CN/classroom.json";

afterEach(cleanup);

function renderToolbar(overrides?: {
  language?: "python" | "javascript" | "java" | "cpp";
  saving?: boolean;
  lastError?: "save" | "limit" | null;
  onLanguageChange?: (
    language: "python" | "javascript" | "java" | "cpp",
  ) => void;
  onSave?: () => void;
}) {
  const props = {
    language: "python" as const,
    saving: false,
    lastError: null,
    onLanguageChange: vi.fn(),
    onSave: vi.fn(),
    ...overrides,
  };
  render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ classroom: classroomMessages }}
    >
      <DraftToolbar {...props} />
    </NextIntlClientProvider>,
  );
  return props;
}

describe("DraftToolbar 工具条", () => {
  it("四语言档位全部在场,当前档位选中(python 默认)", () => {
    renderToolbar();

    for (const language of ["python", "javascript", "java", "cpp"]) {
      expect(screen.getByTestId(`language-option-${language}`)).toBeDefined();
    }
    expect(
      screen
        .getByTestId("language-option-python")
        .getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("切换语言回调携带所选档位", async () => {
    const props = renderToolbar();

    const java = screen.getByTestId("language-option-java");
    java.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(props.onLanguageChange).toHaveBeenCalledWith("java");
  });

  it("保存按钮在场,点击触发 onSave", () => {
    const props = renderToolbar();

    const save = screen.getByTestId("draft-save-button");
    save.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(props.onSave).toHaveBeenCalledTimes(1);
  });

  it("saving 中保存按钮禁用(Disabled 状态陈列)", () => {
    renderToolbar({ saving: true });

    const save = screen.getByTestId("draft-save-button");
    expect((save as HTMLButtonElement).disabled).toBe(true);
  });

  it("lastError=save 时错误标记在场且 role=alert(ARIA 契约)", () => {
    renderToolbar({ lastError: "save" });

    const marker = screen.getByRole("alert");
    expect(marker.getAttribute("data-testid")).toBe("draft-error-marker");
  });

  it("lastError=limit 时错误标记在场(超限语义)", () => {
    renderToolbar({ lastError: "limit" });

    expect(screen.getByRole("alert")).toBeDefined();
  });

  it("正常态无错误标记", () => {
    renderToolbar({ lastError: null });

    expect(screen.queryByTestId("draft-error-marker")).toBeNull();
  });
});
