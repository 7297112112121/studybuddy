/**
 * Alert 基元测试：role 承载、variant 类名、子件 slot 结构。
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Alert, AlertDescription, AlertTitle } from "@/components/alert/alert";

afterEach(() => {
  cleanup();
});

describe("Alert(src/components/alert)", () => {
  it("① 渲染 role=alert 且默认变体挂 bg-card 类", () => {
    const { getByRole } = render(<Alert>提示</Alert>);

    const alert = getByRole("alert");
    expect(alert.textContent).toBe("提示");
    expect(alert.getAttribute("data-slot")).toBe("alert");
    expect(alert.className).toContain("bg-card");
  });

  it("② destructive 变体挂 text-destructive 类", () => {
    const { getByRole } = render(<Alert variant="destructive">错误</Alert>);

    expect(getByRole("alert").className).toContain("text-destructive");
  });

  it("③ AlertTitle 与 AlertDescription 携带各自 data-slot", () => {
    const { getByText } = render(
      <Alert>
        <AlertTitle>标题</AlertTitle>
        <AlertDescription>描述</AlertDescription>
      </Alert>,
    );

    expect(getByText("标题").getAttribute("data-slot")).toBe("alert-title");
    expect(getByText("描述").getAttribute("data-slot")).toBe(
      "alert-description",
    );
  });
});
