/**
 * 全局导航栏测试(src/app/(app)/_shell/AppNavbar.tsx):品牌占位、三段位
 * (工作台/日程安排/我的课堂)与退出登录在场;当前段 aria-current 随
 * pathname 判定。路由经 usePathname 桩接,退出按钮经 authClient 桩接,
 * 文案走全局 i18n 接线。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import AppNavbar from "@/app/(app)/_shell/AppNavbar";
import shellMessages from "@/share/locales/zh-CN/shell.json";
import authMessages from "@/share/locales/zh-CN/auth.json";

const pathState = vi.hoisted(() => ({ pathname: "/calendar" }));

vi.mock("next/navigation", () => ({
  usePathname: () => pathState.pathname,
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock("@/feature/auth/infrastructure/better-auth.client", () => ({
  authClient: { signOut: vi.fn() },
}));

afterEach(cleanup);

function renderNavbar() {
  return render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ shell: shellMessages, auth: authMessages }}
    >
      <AppNavbar />
    </NextIntlClientProvider>,
  );
}

describe("AppNavbar 全局导航栏", () => {
  it("品牌占位、三段位与退出登录在场", () => {
    renderNavbar();

    expect(screen.getByTestId("app-brand").textContent).toBe("StudyBuddy");
    expect(screen.getByTestId("nav-workbench").textContent).toBe("工作台");
    expect(screen.getByTestId("nav-schedule").textContent).toBe("日程安排");
    expect(screen.getByTestId("nav-classroom").textContent).toBe("我的课堂");
    expect(screen.getByRole("button", { name: "退出登录" })).toBeDefined();
  });

  it("URL 所示段 aria-current=page,另一段无", () => {
    pathState.pathname = "/calendar";

    renderNavbar();

    expect(
      screen.getByTestId("nav-schedule").getAttribute("aria-current"),
    ).toBe("page");
    expect(
      screen.getByTestId("nav-workbench").getAttribute("aria-current"),
    ).toBeNull();
  });

  it("导航区无障碍命名(aria-label 逐字)", () => {
    renderNavbar();

    expect(screen.getByRole("navigation").getAttribute("aria-label")).toBe(
      "主导航",
    );
  });

  it("子路径仍高亮所属段(前缀判定),其余段不高亮", () => {
    pathState.pathname = "/calendar/entry-1";

    renderNavbar();

    expect(
      screen.getByTestId("nav-schedule").getAttribute("aria-current"),
    ).toBe("page");
    expect(
      screen.getByTestId("nav-workbench").getAttribute("aria-current"),
    ).toBeNull();
    expect(
      screen.getByTestId("nav-classroom").getAttribute("aria-current"),
    ).toBeNull();
  });

  it("当前段与未选中段的样式词汇区分(active 高亮类/静默类)", () => {
    pathState.pathname = "/classroom";

    renderNavbar();

    const active = screen.getByTestId("nav-classroom");
    expect(active.getAttribute("class")).toContain("bg-muted");
    expect(active.getAttribute("class")).toContain("text-foreground");
    const inactive = screen.getByTestId("nav-workbench");
    expect(inactive.getAttribute("class")).toContain("text-muted-foreground");
    expect(inactive.getAttribute("class")).not.toContain(
      "bg-muted text-foreground",
    );
  });
});
