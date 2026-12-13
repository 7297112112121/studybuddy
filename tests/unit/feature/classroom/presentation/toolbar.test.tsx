/**
 * 草稿工具条组件测试:四语言选择器、保存按钮、saving 禁用态、轻量错误
 * 标记(ARIA role=alert 契约,无弹窗)。store 经 props 注入,文案走
 * classroom 命名空间 i18n(组件测试 mock 边界:不 mock props 契约)。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import { DraftToolbar } from "@/feature/classroom/presentation/components/draft-toolbar";
import classroomMessages from "@/share/locales/zh-CN/classroom.json";

afterEach(cleanup);

function renderToolbar(overrides?: {
  language?: "python" | "javascript" | "java" | "cpp";
  saving?: boolean;
  lastError?: "save" | "limit" | null;
  running?: boolean;
  onLanguageChange?: (
    language: "python" | "javascript" | "java" | "cpp",
  ) => void;
  onSave?: () => void;
  onRun?: () => void;
}) {
  const props = {
    language: "python" as const,
    saving: false,
    lastError: null,
    running: false,
    onLanguageChange: vi.fn(),
    onSave: vi.fn(),
    onRun: vi.fn(),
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
  it("四语言档位全部在场,当前档位选中(python 默认),其余未选", () => {
    renderToolbar();

    for (const language of ["python", "javascript", "java", "cpp"]) {
      expect(screen.getByTestId(`language-option-${language}`)).toBeDefined();
    }
    expect(
      screen
        .getByTestId("language-option-python")
        .getAttribute("aria-selected"),
    ).toBe("true");
    expect(
      screen
        .getByTestId("language-option-javascript")
        .getAttribute("aria-selected"),
    ).toBe("false");
    expect(
      screen.getByTestId("language-option-java").getAttribute("aria-selected"),
    ).toBe("false");
    expect(
      screen.getByTestId("language-option-cpp").getAttribute("aria-selected"),
    ).toBe("false");
  });

  it.each([
    ["python", "Python"],
    ["javascript", "JavaScript"],
    ["java", "Java"],
    ["cpp", "C++"],
  ] as const)("档位 %s 展示语言官方名 %s", (language, label) => {
    renderToolbar({ language });

    expect(screen.getByTestId(`language-option-${language}`).textContent).toBe(
      label,
    );
  });

  it("工具条与选择器的无障碍命名(ARIA aria-label 逐字)", () => {
    renderToolbar();

    const toolbar = screen.getByTestId("draft-toolbar");
    expect(toolbar.getAttribute("aria-label")).toBe("草稿工具条");
    expect(toolbar.getAttribute("role")).toBe("toolbar");
    const listbox = toolbar.querySelector('[role="listbox"]');
    expect(listbox?.getAttribute("aria-label")).toBe("语言");
    expect(toolbar.textContent).toContain("语言");
  });

  it("切换语言回调携带所选档位", async () => {
    const props = renderToolbar();

    const java = screen.getByTestId("language-option-java");
    java.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(props.onLanguageChange).toHaveBeenCalledWith("java");
  });

  it("保存按钮在场(文案逐字),点击触发 onSave", () => {
    const props = renderToolbar();

    const save = screen.getByTestId("draft-save-button");
    expect(save.textContent).toBe("保存");
    save.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(props.onSave).toHaveBeenCalledTimes(1);
  });

  it("saving 中保存按钮禁用且文案为保存中(Disabled 状态陈列)", () => {
    renderToolbar({ saving: true });

    const save = screen.getByTestId("draft-save-button");
    expect((save as HTMLButtonElement).disabled).toBe(true);
    expect(save.textContent).toBe("保存中");
  });

  it("lastError=save 时错误标记在场且文案逐字(ARIA role=alert 契约)", () => {
    renderToolbar({ lastError: "save" });

    const marker = screen.getByRole("alert");
    expect(marker.getAttribute("data-testid")).toBe("draft-error-marker");
    expect(marker.textContent).toBe("保存失败,已保留内容,可重试");
  });

  it("lastError=limit 时错误标记在场且文案逐字(超限语义)", () => {
    renderToolbar({ lastError: "limit" });

    expect(screen.getByRole("alert").textContent).toBe(
      "内容超过 64KB 上限,请精简后再保存",
    );
  });

  it("正常态无错误标记", () => {
    renderToolbar({ lastError: null });

    expect(screen.queryByTestId("draft-error-marker")).toBeNull();
  });
});

describe("DraftToolbar 运行入口", () => {
  it("运行按钮在场,空闲态可点且回调触发", () => {
    const props = renderToolbar();

    const run = screen.getByTestId("draft-run-button");
    expect((run as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(run);
    expect(props.onRun).toHaveBeenCalledTimes(1);
  });

  it("运行中运行按钮禁用且文案为运行中(Disabled 状态陈列)", () => {
    renderToolbar({ running: true });

    const run = screen.getByTestId("draft-run-button");
    expect((run as HTMLButtonElement).disabled).toBe(true);
    expect(run.textContent).toBe("运行中");
  });

  it("空闲态运行按钮文案为运行", () => {
    renderToolbar({ running: false });

    expect(screen.getByTestId("draft-run-button").textContent).toBe("运行");
  });
});
