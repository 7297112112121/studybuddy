/**
 * 管理端登录表单测试(authClient 桩 + 路由桩):拒绝提示抑制表单、提交
 * 接线 authClient.signIn.username、成功送 /admin(角色判定归守卫)、失败
 * 呈现无效提示。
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

import AdminLoginForm from "@/feature/admin/presentation/components/AdminLoginForm";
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
  authClient.signIn.username.mockReset();
  router.replace.mockReset();
});

function renderForm(props: { forbidden?: boolean } = {}) {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <AdminLoginForm forbidden={props.forbidden ?? false} />
    </NextIntlClientProvider>,
  );
}

describe("AdminLoginForm 管理端登录表单", () => {
  it("拒绝态呈现无权限提示且不呈现表单字段", () => {
    renderForm({ forbidden: true });

    expect(screen.getByText("该账户没有管理权限")).toBeDefined();
    expect(screen.queryByLabelText("用户名")).toBeNull();
    expect(screen.queryByRole("button", { name: "登录" })).toBeNull();
  });

  it("提交接线 authClient.signIn.username,成功送 /admin", async () => {
    authClient.signIn.username.mockResolvedValue({ error: null });
    renderForm();

    fireEvent.change(screen.getByLabelText("用户名"), {
      target: { value: "admin01" },
    });
    fireEvent.change(screen.getByLabelText("密码"), {
      target: { value: "secret" },
    });
    fireEvent.click(screen.getByRole("button", { name: "登录" }));

    await waitFor(() => {
      expect(authClient.signIn.username).toHaveBeenCalledWith({
        username: "admin01",
        password: "secret",
      });
      expect(router.replace).toHaveBeenCalledWith("/admin");
    });
  });

  it("登录失败呈现无效提示且不跳转", async () => {
    authClient.signIn.username.mockResolvedValue({
      error: { code: "INVALID_USERNAME_OR_PASSWORD" },
    });
    renderForm();

    fireEvent.click(screen.getByRole("button", { name: "登录" }));

    expect(await screen.findByText("用户名或密码错误")).toBeDefined();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
