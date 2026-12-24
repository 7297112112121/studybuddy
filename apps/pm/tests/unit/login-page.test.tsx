// @vitest-environment jsdom
/**
 * 登录页组件测试(W4):注册提交走自有注册端点。
 * mock 边界:组件之相邻依赖是 fetch(vi.stubGlobal)与 better-auth 客户端
 * (vi.mock auth 客户端模块,登录链路不在本靶)。
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fetchStub = vi.hoisted(() => vi.fn());

vi.stubGlobal("fetch", fetchStub);

vi.mock("@/feature/auth/infrastructure/better-auth.client", () => ({
  authClient: { signIn: { username: vi.fn(async () => ({ error: null })) } },
}));

import { LoginPageClient } from "@/feature/auth/presentation/components/LoginPageClient";

describe("登录页", () => {
  afterEach(() => {
    cleanup();
    fetchStub.mockReset();
  });

  it("S-10 注册提交:POST 自有注册端点并携带表单值", async () => {
    fetchStub.mockResolvedValue(
      new Response(JSON.stringify({ ok: true, data: { id: "u1" } }), {
        headers: { "content-type": "application/json" },
      }),
    );
    render(<LoginPageClient />);
    fireEvent.click(screen.getByRole("button", { name: "没有账号?去注册" }));
    fireEvent.change(screen.getByLabelText("账户名"), {
      target: { value: "haiyu" },
    });
    fireEvent.change(screen.getByLabelText("密码"), {
      target: { value: "12345678" },
    });
    fireEvent.click(screen.getByRole("button", { name: "注册" }));
    await waitFor(() => expect(fetchStub).toHaveBeenCalled());
    const [url, init] = fetchStub.mock.calls[0];
    expect(url).toBe("/api/auth/register");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toMatchObject({
      username: expect.any(String),
      password: expect.any(String),
    });
  });
});
