/**
 * 接口轨(内容域·目录动态化):AC 靶直调 route handler,真依赖落库真值。
 * S-7 接口级:动态目录(docs/aa)新建/列表过滤与非纳管根拒绝。
 * 会话登录走 helpers.signInCookie 基座;唯一造号隔离,无 teardown。
 */
import { afterAll, describe, expect, it, vi } from "vitest";

/**
 * 桩面:直调 route handler 无 Next 请求作用域,getCurrentSession 的
 * next/headers 不可用——以可控 Headers 桩替身,cookie 经 authed 注入。
 */
const headersState = vi.hoisted(() => ({ value: new Headers() }));
vi.mock("next/headers", () => ({
  headers: async () => headersState.value,
}));

import {
  GET as entriesGet,
  POST as entriesPost,
} from "@/app/api/entries/route";
import {
  authedRequest,
  jsonRequest,
  signInCookie,
  uniqueSuffix,
} from "./helpers";

const ACCOUNT = {
  username: "pm_content_dir_endpoint_test",
  password: "12345678",
};

const COOKIE = await signInCookie(ACCOUNT);

function authed(path: string, method: string, body?: unknown): Request {
  return authedRequest(headersState, COOKIE, path, method, body);
}

type Envelope = {
  ok: boolean;
  data?: unknown;
  error?: string;
  fieldErrors?: Record<string, string>;
};

describe("内容端点·目录动态化", () => {
  it("S-7 动态目录新建:docs/aa 直建成功并列入目录过滤(AC-3)", async () => {
    const name = `动态目录条目${uniqueSuffix()}`;
    const createBody = (await (
      await entriesPost(
        authed("/api/entries", "POST", {
          dir: "docs/aa",
          name,
          type: "doc",
          content: "",
        }),
      )
    ).json()) as Envelope;
    expect(createBody.ok).toBe(true);

    const listBody = (await (
      await entriesGet(authed("/api/entries?dir=docs/aa", "GET"))
    ).json()) as { ok: boolean; data?: { name: string }[] };
    expect(listBody.ok).toBe(true);
    expect((listBody.data ?? []).some((item) => item.name === name)).toBe(true);
  });

  it("S-7b 非纳管根目录拒绝:INVALID_INPUT 带字段错误", async () => {
    const body = (await (
      await entriesPost(
        authed("/api/entries", "POST", {
          dir: "src/aa",
          name: `非法目录${uniqueSuffix()}`,
          type: "doc",
        }),
      )
    ).json()) as Envelope;
    expect(body.ok).toBe(false);
    expect(body.error).toBe("INVALID_INPUT");
    expect(body.fieldErrors?.dir).toBeTruthy();
  });
});

afterAll(async () => {
  const { db } = await import("@/config/db");
  await db.$client.end();
});
