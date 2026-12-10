/**
 * 管理端顶栏测试(authClient 桩 + 路由桩):身份渲染与退出接线——signOut
 * 后送管理端登录页,真 reject 吞掉仍强制跳转。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AdminTopbar from "@/feature/admin/presentation/components/AdminTopbar";
import adminMessages from "@/share/locales/zh-CN/admin.json";

const authClient = vi.hoisted(() => ({
  signIn: { username: vi.fn() },
  signOut: vi.fn(),
}));

const router = vi.hoisted(() => ({
  replace: vi.fn(),
}));

vi.mock("@/feature/auth/infrastructure/better-auth.client", () => ({
  authClient,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

afterEach(() => {
  cleanup();
  authClient.signOut.mockReset();
  router.replace.mockReset();
});

function renderTopbar() {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <AdminTopbar username="admin01" />
    </NextIntlClientProvider>,
  );
}

describe("AdminTopbar 管理端顶栏", () => {
  it("渲染管理员身份", () => {
    renderTopbar();

    expect(screen.getByText("admin01")).toBeDefined();
    expect(screen.getByRole("button", { name: "退出登录" })).toBeDefined();
  });

  it("点退出调用 signOut 并送管理端登录页", async () => {
    authClient.signOut.mockResolvedValue(undefined);
    renderTopbar();

    fireEvent.click(screen.getByRole("button", { name: "退出登录" }));

    await waitFor(() => {
      expect(authClient.signOut).toHaveBeenCalledTimes(1);
      expect(router.replace).toHaveBeenCalledWith("/admin/login");
    });
  });

  it("退出真 reject 仍强制跳转", async () => {
    authClient.signOut.mockRejectedValue(new Error("network down"));
    renderTopbar();

    fireEvent.click(screen.getByRole("button", { name: "退出登录" }));

    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith("/admin/login");
    });
  });
});
