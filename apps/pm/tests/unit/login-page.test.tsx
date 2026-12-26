// @vitest-environment jsdom
/**
 * 登录页组件测试(FIX-22):登录提交走 Better Auth 客户端,注册入口已移除。
 * mock 边界:组件之相邻依赖是 better-auth 客户端(vi.mock,登录跳转不在本靶;
 * 用失败态承接,规避 jsdom 未实现的导航)。
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const signInUsername = vi.hoisted(() => vi.fn());

vi.mock("@/feature/auth/infrastructure/better-auth.client", () => ({
  authClient: { signIn: { username: signInUsername } },
}));

import { LoginPageClient } from "@/feature/auth/presentation/components/LoginPageClient";

describe("登录页", () => {
  afterEach(() => {
    cleanup();
    signInUsername.mockReset();
  });

  it("登录提交:经 Better Auth 客户端携带表单值,失败归一提示", async () => {
    signInUsername.mockResolvedValue({ error: { message: "invalid" } });
    render(<LoginPageClient />);
    fireEvent.change(screen.getByLabelText("账户名"), {
      target: { value: "haiyu" },
    });
    fireEvent.change(screen.getByLabelText("密码"), {
      target: { value: "123456asd" },
    });
    fireEvent.click(screen.getByRole("button", { name: "登录" }));
    await waitFor(() =>
      expect(signInUsername).toHaveBeenCalledWith({
        username: "haiyu",
        password: "123456asd",
      }),
    );
    expect(
      await screen.findByText("登录失败,请核对账户名与密码"),
    ).toBeDefined();
  });

  it("注册入口已移除:无注册切换与注册按钮", () => {
    render(<LoginPageClient />);
    expect(screen.queryByText("没有账号?去注册")).toBeNull();
    expect(screen.queryByRole("button", { name: "注册" })).toBeNull();
    expect(screen.queryByText("已有账号?去登录")).toBeNull();
  });
});
